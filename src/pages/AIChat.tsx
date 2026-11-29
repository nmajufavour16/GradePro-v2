import React, { useState, useRef, useEffect } from 'react';
import { collection, query, where, onSnapshot, addDoc, doc, getDocs, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '@/src/firebase';
import { useAuth } from '@/src/contexts/AuthContext';
import { useData } from '@/src/contexts/DataContext';
import { calculateCGPA } from '@/src/utils/gpa';
import { generateAIContent } from '@/src/utils/aiClient';
import ReactMarkdown from 'react-markdown';
import { MessageCircle, Send, Loader2, Sparkles, Plus, Trash2, X, Menu, ChevronLeft, ChevronRight, Image as ImageIcon, Brain } from 'lucide-react';
import { ChatSession, ChatMessage } from '@/src/types';
import { motion, AnimatePresence } from 'motion/react';

export default function AIChat() {
  const { user, profile } = useAuth();
  const { semesters, courses } = useData();
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [isHighThinking, setIsHighThinking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, 'chatSessions'),
      where('userId', '==', user.uid)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const loadedSessions = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as ChatSession[];

      loadedSessions.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

      setSessions(loadedSessions);

      if (loadedSessions.length > 0) {
        setActiveSessionId(prev => prev ?? loadedSessions[0].id);
      }
    });

    return () => unsubscribe();
  }, [user]);

  useEffect(() => {
    if (!activeSessionId || !user) {
      setMessages([]);
      return;
    }

    const q = query(
      collection(db, 'chatMessages'),
      where('chatId', '==', activeSessionId),
      where('userId', '==', user.uid)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const loadedMessages = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as ChatMessage[];

      loadedMessages.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

      setMessages(loadedMessages);
    });

    return () => unsubscribe();
  }, [activeSessionId, user]);

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages]);

  const createNewSession = async () => {
    if (!user) return;
    try {
      const docRef = await addDoc(collection(db, 'chatSessions'), {
        userId: user.uid,
        title: 'New Chat',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      setActiveSessionId(docRef.id);
    } catch (error) {
      console.error("Error creating session", error);
    }
  };

  const deleteSession = async (e: React.MouseEvent, sessionId: string) => {
    e.stopPropagation();
    try {
      await deleteDoc(doc(db, 'chatSessions', sessionId));

      const q = query(collection(db, 'chatMessages'), where('chatId', '==', sessionId));
      const snapshot = await getDocs(q);
      const deletePromises = snapshot.docs.map(messageDoc => deleteDoc(doc(db, 'chatMessages', messageDoc.id)));
      await Promise.all(deletePromises);

      if (activeSessionId === sessionId) {
        const remainingSessions = sessions.filter(s => s.id !== sessionId);
        setActiveSessionId(remainingSessions.length > 0 ? remainingSessions[0].id : null);
      }
    } catch (error) {
      console.error("Error deleting session:", error);
    }
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setErrorMsg(null);
      if (file.size > 5 * 1024 * 1024) {
        setErrorMsg('Image is too large. Please select an image under 5MB.');
        e.target.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;
          const MAX_SIZE = 800;

          if (width > height) {
            if (width > MAX_SIZE) {
              height *= MAX_SIZE / width;
              width = MAX_SIZE;
            }
          } else {
            if (height > MAX_SIZE) {
              width *= MAX_SIZE / height;
              height = MAX_SIZE;
            }
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, width, height);

          let resizedBase64 = canvas.toDataURL('image/jpeg', 0.7);
          if (resizedBase64.length > 700000) {
            resizedBase64 = canvas.toDataURL('image/jpeg', 0.4);
          }

          if (resizedBase64.length > 900000) {
            setErrorMsg('Image is too complex or large to process safely. Please use a simpler image.');
            return;
          }

          setSelectedImage(resizedBase64);
        };
        img.src = reader.result as string;
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSend = async () => {
    if ((!input.trim() && !selectedImage) || isLoading || !user) return;

    let currentSessionId = activeSessionId;
    const userMessage = input.trim();
    const currentImage = selectedImage;
    const currentThinking = isHighThinking;

    setInput('');
    setSelectedImage(null);
    setIsLoading(true);

    try {
      if (!currentSessionId) {
        const docRef = await addDoc(collection(db, 'chatSessions'), {
          userId: user.uid,
          title: userMessage ? (userMessage.substring(0, 30) + (userMessage.length > 30 ? '...' : '')) : 'Image Analysis',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
        currentSessionId = docRef.id;
        setActiveSessionId(currentSessionId);
      }

      const messageData: any = {
        chatId: currentSessionId,
        userId: user.uid,
        role: 'user',
        content: userMessage || (currentImage ? 'Analyzed an image' : ''),
        isThinking: currentThinking,
        createdAt: new Date().toISOString()
      };
      if (currentImage) {
        messageData.imageUrl = currentImage;
      }
      await addDoc(collection(db, 'chatMessages'), messageData);

      const gradingScale = profile?.gradingScale ?? 5.0;
      const cgpa = calculateCGPA(semesters, courses, gradingScale);
      const totalUnits = courses.reduce((acc, c) => acc + (Number(c.units) || 0), 0);

      const context = `
        You are GradePro AI, a comprehensive Study Assistant and academic tutor.
        The student's name is ${profile?.displayName || 'Student'}.
        They are a ${profile?.level || ''} student in the ${profile?.department || ''} department at ${profile?.institution || ''}.
        
        Your primary goal is to help the user learn, understand concepts deeply, and succeed academically. 
        
        IMPORTANT RULES:
        1. DIRECT ANSWER FIRST: Always provide a direct, concise answer to the user's question at the very beginning of your response.
        2. EXPLAIN LATER: After the direct answer, provide a detailed explanation to help the user understand the concept deeply.
        3. FOCUS ON LEARNING: Ensure the user truly understands the solutions you provide.
        4. NO CGPA FOCUS: DO NOT mention or focus on their CGPA unless the user explicitly asks about it.
        5. FORMATTING: Use markdown for readability.
        6. LENGTH: You are encouraged to provide thorough explanations. Do not be overly brief after the initial direct answer.

        [Optional Context if they ask about grades]
        Current CGPA: ${cgpa} / ${profile?.gradingScale || 5.0}
        Target CGPA: ${profile?.targetCGPA || 4.5}
        Total Units: ${totalUnits}
      `;

      const historyContents = messages.map(m => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
      }));

      const currentParts: any[] = [];
      if (userMessage) {
        currentParts.push({ text: userMessage });
      }
      if (currentImage) {
        const base64Data = currentImage.split(',')[1];
        const mimeType = currentImage.split(';')[0].split(':')[1];
        currentParts.push({
          inlineData: {
            data: base64Data,
            mimeType: mimeType
          }
        });
      }

      historyContents.push({
        role: 'user',
        parts: currentParts
      });

      const response = await generateAIContent({
        contents: historyContents,
        systemInstruction: context,
        thinkingLevel: currentThinking ? 'HIGH' : 'MEDIUM',
      });

      const aiResponse = response.text || 'I am not sure how to respond to that.';

      await addDoc(collection(db, 'chatMessages'), {
        chatId: currentSessionId,
        userId: user.uid,
        role: 'assistant',
        content: aiResponse,
        createdAt: new Date().toISOString()
      });

      const session = sessions.find(s => s.id === currentSessionId);
      if (session && (session.title === 'New Chat' || messages.length === 0)) {
        const titleResponse = await generateAIContent({
          contents: [{ role: 'user', parts: [{ text: `Generate a very short, 3-5 word title for a chat that starts with this: "${userMessage || 'Image Analysis'}". Output ONLY the title.` }] }],
          thinkingLevel: 'LOW',
        });
        const newTitle = titleResponse.text?.trim().replace(/^"|"$/g, '') || (userMessage ? userMessage.substring(0, 30) : 'Image Analysis');
        await updateDoc(doc(db, 'chatSessions', currentSessionId), {
          title: newTitle,
          updatedAt: new Date().toISOString()
        });
      } else {
        await updateDoc(doc(db, 'chatSessions', currentSessionId), {
          updatedAt: new Date().toISOString()
        });
      }

    } catch (error) {
      console.error('AI Error:', error);
      if (currentSessionId) {
        await addDoc(collection(db, 'chatMessages'), {
          chatId: currentSessionId,
          userId: user.uid,
          role: 'assistant',
          content: `Sorry, I encountered an error. If you attached an image, it might be too large or not in a supported format. Please try again with a smaller image or just text. Error details: ${error instanceof Error ? error.message : String(error)}`,
          createdAt: new Date().toISOString()
        });
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="h-[calc(100dvh-6.25rem)] md:h-[calc(100dvh-4rem)] flex flex-col md:flex-row bg-white rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden">
      {/* Sidebar - Chat History */}
      <div
        className={`fixed inset-0 z-40 bg-slate-900/30 backdrop-blur-xs transition-opacity md:hidden ${
          isSidebarOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        onClick={() => setIsSidebarOpen(false)}
      />

      <div
        className={`absolute inset-y-0 left-0 z-50 bg-white border-r border-slate-200 transform transition-all duration-300 ease-in-out md:relative md:translate-x-0 ${
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        } ${isSidebarCollapsed ? 'md:w-16' : 'md:w-64 w-64'}`}
      >
        <div className="h-full flex flex-col relative">
          {/* Collapse Toggle Button (Desktop) */}
          <button
            onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            className="hidden md:flex absolute -right-3 top-1/2 -translate-y-1/2 bg-white border border-slate-200 rounded-full p-1 text-slate-400 hover:text-slate-700 shadow-sm z-10 hover:scale-110 transition-transform"
            aria-label={isSidebarCollapsed ? 'Expand history' : 'Collapse history'}
          >
            {isSidebarCollapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronLeft className="h-3 w-3" />}
          </button>

          <div className={`p-4 flex items-center ${isSidebarCollapsed ? 'justify-center' : 'justify-between'}`}>
            {!isSidebarCollapsed && <h3 className="font-semibold text-slate-800 text-sm tracking-wide">Recent</h3>}
            <div className="flex items-center gap-1">
              {!isSidebarCollapsed && (
                <button
                  onClick={() => {
                    createNewSession();
                    setIsSidebarOpen(false);
                  }}
                  className="p-1 text-slate-400 hover:text-indigo-600 transition-colors"
                  title="New Chat"
                >
                  <Plus className="h-5 w-5" />
                </button>
              )}
              <button onClick={() => setIsSidebarOpen(false)} className="md:hidden p-1 text-slate-400 hover:text-slate-600">
                <X className="h-4 w-4" />
              </button>
            </div>
            {isSidebarCollapsed && (
              <button
                onClick={() => {
                  createNewSession();
                  setIsSidebarOpen(false);
                }}
                className="text-slate-400 hover:text-indigo-600 transition-colors mt-2"
                title="New Chat"
              >
                <Plus className="h-5 w-5" />
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto px-2 space-y-0.5 mt-1">
            {sessions.map(session => (
              <div key={session.id} className="relative group">
                <button
                  onClick={() => {
                    setActiveSessionId(session.id);
                    setIsSidebarOpen(false);
                  }}
                  title={isSidebarCollapsed ? session.title : ''}
                  className={`w-full text-left px-3 py-2.5 rounded-lg text-sm transition-all flex items-center pr-8 ${
                    isSidebarCollapsed ? 'justify-center pr-3' : 'space-x-3'
                  } ${
                    activeSessionId === session.id
                      ? 'bg-indigo-50 text-indigo-700 font-medium'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <MessageCircle
                    className={`h-4 w-4 shrink-0 transition-colors ${
                      activeSessionId === session.id ? 'text-indigo-600' : 'text-slate-400'
                    }`}
                  />
                  {!isSidebarCollapsed && <span className="truncate">{session.title}</span>}
                </button>
                {!isSidebarCollapsed && (
                  <button
                    onClick={(e) => deleteSession(e, session.id)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded opacity-100 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 transition-all"
                    title="Delete Chat"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col h-full min-w-0 relative">
        {/* Header */}
        <div className="pt-4 sm:pt-5 pb-3 px-4 sm:px-6 lg:px-10 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-2.5 sm:space-x-3">
            <button
              onClick={() => setIsSidebarOpen(true)}
              className="md:hidden p-2 -ml-1 text-slate-500 hover:text-slate-800 transition-colors rounded-lg hover:bg-slate-100"
              aria-label="Open chat history"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h2 className="font-semibold text-slate-900 tracking-tight text-base sm:text-lg flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-600" />
              GradePro AI
            </h2>
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={() => {
                createNewSession();
                setIsSidebarOpen(false);
              }}
              className="p-2 text-slate-500 hover:bg-slate-100 hover:text-indigo-600 transition-all rounded-lg"
              title="New Chat"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-3.5 sm:px-6 lg:px-10 pb-36">
          <div className="max-w-3xl mx-auto space-y-6 sm:space-y-8 pt-4">
            {messages.length === 0 && !isLoading ? (
              <div className="min-h-[45vh] flex flex-col items-center justify-center text-center space-y-5 px-4">
                <div className="h-16 w-16 sm:h-20 sm:w-20 bg-gradient-to-br from-indigo-50 to-white border border-indigo-100 rounded-2xl flex items-center justify-center shadow-sm">
                  <Sparkles className="h-8 w-8 sm:h-10 sm:w-10 text-indigo-600" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight">How can I help you?</h3>
                  <p className="text-slate-500 text-xs sm:text-sm max-w-[280px] mx-auto leading-relaxed">
                    I'm ready to assist with assignments, study plans, or any academic topics.
                  </p>
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  {msg.role === 'assistant' && (
                    <div className="h-7 w-7 sm:h-8 sm:w-8 rounded-full bg-indigo-50 border border-indigo-100 flex items-center justify-center shrink-0 mr-2.5 sm:mr-4 mt-1">
                      <Sparkles className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-indigo-600" />
                    </div>
                  )}
                  <div
                    className={`max-w-[88%] sm:max-w-[78%] rounded-2xl text-sm sm:text-[15px] leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-slate-100 text-slate-900 px-4 sm:px-5 py-3 sm:py-3.5 rounded-tr-sm font-medium'
                        : 'text-slate-800 min-w-0'
                    }`}
                  >
                    {msg.imageUrl && (
                      <div className="mb-3 rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                        <img src={msg.imageUrl} alt="Uploaded content" className="max-h-60 w-auto object-contain" referrerPolicy="no-referrer" />
                      </div>
                    )}
                    {msg.role === 'assistant' ? (
                      <div className="prose prose-slate prose-sm sm:prose-base max-w-none prose-p:leading-relaxed prose-pre:bg-slate-50 prose-pre:border prose-pre:border-slate-200 prose-pre:text-slate-800 prose-headings:font-semibold prose-a:text-indigo-600 hover:prose-a:text-indigo-500">
                        <ReactMarkdown>{msg.content}</ReactMarkdown>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-1.5 break-words">
                        {msg.content}
                        {msg.isThinking && (
                          <span className="text-[10px] opacity-60 flex items-center gap-1 font-normal tracking-wide uppercase">
                            <Brain className="h-3 w-3" /> High Thinking
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
            {isLoading && (
              <div className="flex justify-start items-center">
                <div className="h-7 w-7 sm:h-8 sm:w-8 rounded-full bg-indigo-50 border border-indigo-100 flex items-center justify-center shrink-0 mr-3 sm:mr-4">
                  <Sparkles className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-indigo-600 opacity-60" />
                </div>
                <div className="flex space-x-1.5 pt-1">
                  <div className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                  <div className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: '150ms' }} />
                  <div className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: '300ms' }} />
                </div>
              </div>
            )}
            <div ref={messagesEndRef} className="h-4" />
          </div>
        </div>

        {/* Input */}
        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-white via-white/95 to-transparent pt-6 pb-3 sm:pb-5 px-3 sm:px-4">
          <div className="max-w-3xl mx-auto">
            {errorMsg && (
              <div className="mb-3 flex items-center justify-between gap-3 bg-red-50 border border-red-200 text-red-700 text-xs font-medium px-4 py-2.5 rounded-xl">
                <span>{errorMsg}</span>
                <button
                  type="button"
                  onClick={() => setErrorMsg(null)}
                  className="text-red-500 hover:text-red-700 p-0.5"
                  aria-label="Dismiss error"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            <AnimatePresence>
              {selectedImage && (
                <motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.95 }}
                  className="mb-3 flex items-center gap-3 bg-white border border-slate-200 rounded-xl p-2 w-fit shadow-sm"
                >
                  <div className="relative h-12 w-12 sm:h-14 sm:w-14 rounded-md overflow-hidden bg-slate-50">
                    <img src={selectedImage} alt="Preview" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
                  </div>
                  <div className="pr-2">
                    <p className="text-xs font-medium text-slate-700">Image attached</p>
                    <button
                      onClick={() => setSelectedImage(null)}
                      className="text-[10px] text-red-500 hover:text-red-700 font-medium uppercase tracking-wider"
                    >
                      Remove
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="bg-slate-50 border border-slate-200 rounded-2xl shadow-sm flex flex-col focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-100 focus-within:bg-white transition-all duration-200">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                placeholder="Ask me anything..."
                disabled={isLoading}
                className="w-full px-4 sm:px-5 py-3 sm:py-3.5 bg-transparent text-slate-900 placeholder-slate-400 outline-none disabled:opacity-50 text-sm sm:text-[15px]"
              />
              <div className="flex items-center justify-between px-2.5 sm:px-3 pb-2.5 sm:pb-3">
                <div className="flex items-center gap-1">
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleImageSelect}
                    accept="image/*"
                    className="hidden"
                  />
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 rounded-full transition-colors"
                    title="Attach Image"
                  >
                    <ImageIcon className="h-5 w-5" strokeWidth={1.5} />
                  </button>
                  <button
                    onClick={() => setIsHighThinking(!isHighThinking)}
                    className={`p-2 rounded-full transition-colors flex items-center gap-2 ${
                      isHighThinking
                        ? 'text-indigo-600 bg-indigo-50 hover:bg-indigo-100'
                        : 'text-slate-500 hover:text-slate-800 hover:bg-slate-200/60'
                    }`}
                    title="High Thinking"
                  >
                    <Brain className={`h-5 w-5 ${isHighThinking ? 'animate-pulse' : ''}`} strokeWidth={1.5} />
                  </button>
                </div>

                <button
                  onClick={handleSend}
                  disabled={(!input.trim() && !selectedImage) || isLoading}
                  className={`p-2 rounded-full transition-all ${
                    (!input.trim() && !selectedImage) || isLoading
                      ? 'bg-slate-200 text-slate-400'
                      : 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm active:scale-95'
                  }`}
                >
                  {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4 ml-0.5" />}
                </button>
              </div>
            </div>
            <div className="text-center mt-2">
              <p className="text-[11px] text-slate-400">GradePro AI can make mistakes. Consider verifying important information.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
