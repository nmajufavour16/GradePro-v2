import React, { useState, useRef, useEffect } from 'react';
import { collection, query, where, onSnapshot, addDoc, doc, getDocs, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { calculateCGPA } from '../utils/gpa';
import { generateAIContent } from '../utils/aiClient';
import ReactMarkdown from 'react-markdown';
import { MessageCircle, Send, Loader2, Plus, X, ChevronLeft, ChevronRight, History, Trash2 } from 'lucide-react';
import { AISparklesIcon } from './AISparklesIcon';
import { ChatSession, ChatMessage } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { useLocation } from 'react-router-dom';

export default function FloatingAIChat() {
  const { user, profile } = useAuth();
  const { semesters, courses } = useData();
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isHistoryCollapsed, setIsHistoryCollapsed] = useState(false);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const [windowWidth, setWindowWidth] = useState(typeof window !== 'undefined' ? window.innerWidth : 1024);

  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const isVisible = ['/dashboard', '/semesters'].some(path => location.pathname.startsWith(path));

  useEffect(() => {
    if (!user || !isOpen || !isVisible) return;
    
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
    }, (error) => {
      console.error('Error fetching sessions:', error);
    });

    return () => unsubscribe();
  }, [user, isOpen, isVisible]);

  useEffect(() => {
    if (!activeSessionId || !isOpen || !isVisible || !user) {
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
    }, (error) => {
      console.error('Error fetching messages:', error);
    });

    return () => unsubscribe();
  }, [activeSessionId, isOpen, isVisible, user]);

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
      setShowHistory(false);
    } catch (error) {
      console.error("Error creating session", error);
    }
  };

  const deleteSession = async (e: React.MouseEvent, sessionId: string) => {
    e.stopPropagation();
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'chatSessions', sessionId));
      
      const q = query(
        collection(db, 'chatMessages'),
        where('chatId', '==', sessionId),
        where('userId', '==', user.uid)
      );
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

  const handleSend = async () => {
    if (!input.trim() || isLoading || !user) return;

    let currentSessionId = activeSessionId;
    const userMessage = input.trim();
    setInput('');
    setIsLoading(true);

    try {
      if (!currentSessionId) {
        const docRef = await addDoc(collection(db, 'chatSessions'), {
          userId: user.uid,
          title: userMessage.substring(0, 30) + (userMessage.length > 30 ? '...' : ''),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
        currentSessionId = docRef.id;
        setActiveSessionId(currentSessionId);
      }

      await addDoc(collection(db, 'chatMessages'), {
        chatId: currentSessionId,
        userId: user.uid,
        role: 'user',
        content: userMessage,
        createdAt: new Date().toISOString()
      });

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

      const historyContents: Array<{ role: 'user' | 'model'; parts: any[] }> = [];
      for (const m of messages) {
        const text = (m.content || '').trim();
        if (!text || text.startsWith('Sorry, I encountered an error.')) {
          continue;
        }
        const role: 'user' | 'model' = m.role === 'assistant' ? 'model' : 'user';
        if (historyContents.length === 0 && role === 'model') {
          continue;
        }
        const lastEntry = historyContents[historyContents.length - 1];
        if (lastEntry && lastEntry.role === role) {
          lastEntry.parts.push({ text });
        } else {
          historyContents.push({ role, parts: [{ text }] });
        }
      }

      const lastHistory = historyContents[historyContents.length - 1];
      if (lastHistory && lastHistory.role === 'user') {
        lastHistory.parts.push({ text: userMessage });
      } else {
        historyContents.push({
          role: 'user',
          parts: [{ text: userMessage }],
        });
      }

      const response = await generateAIContent({
        contents: historyContents,
        systemInstruction: context,
        thinkingLevel: 'LOW',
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
      const shouldUpdateTitle =
        !session || session.title === 'New Chat' || messages.length === 0;

      await updateDoc(doc(db, 'chatSessions', currentSessionId), {
        updatedAt: new Date().toISOString()
      }).catch(() => {});

      if (shouldUpdateTitle && currentSessionId) {
        const sessionToTitle = currentSessionId;
        const fallbackTitle = userMessage.substring(0, 30) + (userMessage.length > 30 ? '...' : '');
        void (async () => {
          try {
            const titleResponse = await generateAIContent({
              contents: [{ role: 'user', parts: [{ text: `Generate a very short, 3-5 word title for a chat that starts with this question: "${userMessage}". Output ONLY the title.` }] }],
              thinkingLevel: 'LOW',
            });
            const newTitle = titleResponse.text?.trim().replace(/^"|"$/g, '') || fallbackTitle;
            await updateDoc(doc(db, 'chatSessions', sessionToTitle), {
              title: newTitle,
              updatedAt: new Date().toISOString()
            });
          } catch {
            await updateDoc(doc(db, 'chatSessions', sessionToTitle), {
              title: fallbackTitle,
              updatedAt: new Date().toISOString()
            }).catch(() => {});
          }
        })();
      }

    } catch (error) {
      console.error('AI Error:', error);
      if (currentSessionId) {
        await addDoc(collection(db, 'chatMessages'), {
          chatId: currentSessionId,
          userId: user.uid,
          role: 'assistant',
          content: `Sorry, I encountered an error. Please try again later. Error: ${error instanceof Error ? error.message : String(error)}`,
          createdAt: new Date().toISOString()
        }).catch(() => {});
      }
    } finally {
      setIsLoading(false);
    }
  };

  if (!user || !isVisible) return null;

  const isMobile = windowWidth < 768;
  const panelWidth = isMobile
    ? 'calc(100vw - 1.5rem)'
    : showHistory
    ? isHistoryCollapsed
      ? '464px'
      : '640px'
    : '400px';

  return (
    <div className="fixed bottom-4 right-3 sm:bottom-6 sm:right-6 z-50 flex flex-col items-end">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 20 }}
            animate={{
              opacity: 1,
              scale: 1,
              y: 0,
              width: panelWidth,
            }}
            exit={{ opacity: 0, scale: 0.92, y: 20 }}
            className="mb-3 h-[min(600px,calc(100dvh-6.5rem))] max-w-[calc(100vw-1.5rem)] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden transition-all duration-300"
          >
            {/* Header */}
            <div className="p-3.5 sm:p-4 bg-indigo-600 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center space-x-2">
                <AISparklesIcon className="h-5 w-5" />
                <span className="font-bold text-sm sm:text-base">GradePro AI</span>
              </div>
              <div className="flex items-center space-x-1 sm:space-x-2">
                <button 
                  onClick={createNewSession}
                  className="p-1.5 hover:bg-white/10 rounded-lg transition-colors flex items-center space-x-1"
                  title="New Chat"
                >
                  <Plus className="h-5 w-5" />
                  <span className="text-xs font-medium hidden sm:inline">New Chat</span>
                </button>
                <button 
                  onClick={() => setShowHistory(!showHistory)}
                  className="p-1.5 hover:bg-white/10 rounded-lg transition-colors"
                  title="Chat History"
                >
                  <History className="h-5 w-5" />
                </button>
                <button 
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 hover:bg-white/10 rounded-lg transition-colors"
                  aria-label="Close AI chat"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 flex overflow-hidden relative">
              {/* History Sidebar */}
              <AnimatePresence>
                {showHistory && (
                  <motion.div
                    initial={{ width: 0, opacity: 0 }}
                    animate={{ 
                      width: isMobile ? '100%' : (isHistoryCollapsed ? 64 : 240), 
                      opacity: 1 
                    }}
                    exit={{ width: 0, opacity: 0 }}
                    className={`${
                      isMobile ? 'absolute inset-0 z-20' : 'relative'
                    } h-full bg-slate-50 border-r border-slate-200 flex flex-col transition-all duration-300 ease-in-out`}
                  >
                    {!isMobile && (
                      <button
                        onClick={() => setIsHistoryCollapsed(!isHistoryCollapsed)}
                        className="absolute -right-3 top-4 bg-white border border-slate-200 rounded-full p-1 text-slate-400 hover:text-indigo-600 shadow-sm z-20"
                      >
                        {isHistoryCollapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronLeft className="h-3 w-3" />}
                      </button>
                    )}

                    <div className={`p-4 border-b border-slate-200 flex items-center bg-white ${isHistoryCollapsed && !isMobile ? 'justify-center' : 'justify-between'}`}>
                      {(!isHistoryCollapsed || isMobile) && <h3 className="font-bold text-slate-800 text-sm">History</h3>}
                      {isHistoryCollapsed && !isMobile && <History className="h-4 w-4 text-slate-400" />}
                      {isMobile && (
                        <button
                          onClick={() => setShowHistory(false)}
                          className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
                          aria-label="Close history"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                    <div className="p-2 border-b border-slate-200">
                      <button
                        onClick={createNewSession}
                        title={isHistoryCollapsed && !isMobile ? 'New Chat' : ''}
                        className={`w-full flex items-center justify-center space-x-2 bg-indigo-50 text-indigo-600 rounded-xl hover:bg-indigo-100 transition-colors ${isHistoryCollapsed && !isMobile ? 'p-2' : 'px-3 py-2'}`}
                      >
                        <Plus className="h-4 w-4" />
                        {(!isHistoryCollapsed || isMobile) && <span className="text-xs font-medium">New Chat</span>}
                      </button>
                    </div>
                    <div className="flex-1 overflow-y-auto p-2 space-y-1">
                      {sessions.map(session => (
                        <div key={session.id} className="relative group">
                          <button
                            onClick={() => {
                              setActiveSessionId(session.id);
                              if (isMobile) setShowHistory(false);
                            }}
                            title={isHistoryCollapsed && !isMobile ? session.title : ''}
                            className={`w-full text-left px-2 py-2 rounded-lg text-xs transition-colors flex items-center space-x-2 pr-8
                              ${isHistoryCollapsed && !isMobile ? 'justify-center pr-2' : ''}
                              ${activeSessionId === session.id
                                ? 'bg-indigo-100 text-indigo-900 font-medium'
                                : 'text-slate-600 hover:bg-slate-200/70'}
                            `}
                          >
                            <MessageCircle className="h-3 w-3 shrink-0" />
                            {(!isHistoryCollapsed || isMobile) && <span className="truncate">{session.title}</span>}
                          </button>
                          {(!isHistoryCollapsed || isMobile) && (
                            <button
                              onClick={(e) => deleteSession(e, session.id)}
                              className="absolute right-1 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded opacity-100 md:opacity-0 md:group-hover:opacity-100 focus-within:opacity-100 transition-all"
                              title="Delete Chat"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Chat Content */}
              <div className="flex-1 flex flex-col bg-white min-w-0">
                <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-4">
                  {messages.length === 0 && !isLoading ? (
                    <div className="h-full flex flex-col items-center justify-center text-center space-y-4 py-10">
                      <div className="h-12 w-12 bg-indigo-50 border border-indigo-100 rounded-2xl flex items-center justify-center">
                        <AISparklesIcon className="h-6 w-6 text-indigo-600" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">How can I help you?</h3>
                        <p className="text-xs text-slate-500 mt-1 max-w-[200px]">Ask me about your courses, study plans, or any academic topics.</p>
                      </div>
                    </div>
                  ) : (
                    messages.map((msg) => (
                      <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div className={`
                          max-w-[85%] p-3 rounded-2xl text-sm break-words
                          ${msg.role === 'user' 
                            ? 'bg-indigo-600 text-white rounded-tr-none shadow-sm' 
                            : 'bg-slate-50 text-slate-800 border border-slate-100 rounded-tl-none shadow-sm'}
                        `}>
                          {msg.role === 'assistant' ? (
                            <div className="prose prose-sm max-w-none prose-indigo">
                              <ReactMarkdown>{msg.content}</ReactMarkdown>
                            </div>
                          ) : (
                            msg.content
                          )}
                        </div>
                      </div>
                    ))
                  )}
                  {isLoading && (
                    <div className="flex justify-start">
                      <div className="bg-slate-50 p-3 rounded-2xl rounded-tl-none border border-slate-100 shadow-sm">
                        <Loader2 className="h-4 w-4 text-indigo-600 animate-spin" />
                      </div>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Input */}
                <div className="p-3 sm:p-4 bg-white border-t border-slate-100 shrink-0">
                  <div className="flex items-center space-x-2">
                    <input
                      type="text"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                      placeholder="Ask GradePro AI..."
                      disabled={isLoading}
                      className="flex-1 min-w-0 px-3.5 sm:px-4 py-2 bg-slate-50 text-slate-900 placeholder:text-slate-400 border border-slate-200 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 rounded-xl text-sm transition-all outline-none disabled:opacity-50"
                    />
                    <button
                      onClick={handleSend}
                      disabled={!input.trim() || isLoading}
                      className="p-2.5 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shrink-0"
                      aria-label="Send message"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.button
        id="tour-ai-button"
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => setIsOpen(!isOpen)}
        aria-label={isOpen ? 'Close GradePro AI' : 'Open GradePro AI'}
        className={`
          h-12 w-12 sm:h-14 sm:w-14 rounded-full flex items-center justify-center shadow-2xl transition-all duration-300
          ${isOpen ? 'bg-white text-indigo-600 border border-slate-200' : 'bg-indigo-600 text-white'}
        `}
      >
        {isOpen ? <X className="h-5 w-5 sm:h-6 sm:w-6" /> : <AISparklesIcon className="h-5 w-5 sm:h-6 sm:w-6" />}
      </motion.button>
    </div>
  );
}
