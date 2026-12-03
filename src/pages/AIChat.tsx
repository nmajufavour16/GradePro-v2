import React, { useState, useRef, useEffect } from 'react';
import {
  collection,
  query,
  where,
  onSnapshot,
  addDoc,
  doc,
  getDocs,
  updateDoc,
  deleteDoc,
} from 'firebase/firestore';
import { db } from '@/src/firebase';
import { useAuth } from '@/src/contexts/AuthContext';
import { useData } from '@/src/contexts/DataContext';
import { calculateCGPA } from '@/src/utils/gpa';
import { generateAIContent } from '@/src/utils/aiClient';
import ReactMarkdown from 'react-markdown';
import {
  MessageSquare,
  ArrowUp,
  Loader2,
  Plus,
  Trash2,
  X,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Image as ImageIcon,
  Brain,
  Copy,
  Check,
  BookOpen,
  Calendar,
  HelpCircle,
  Target,
} from 'lucide-react';
import { AISparklesIcon } from '@/src/components/AISparklesIcon';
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
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isDesktopSidebarOpen, setIsDesktopSidebarOpen] = useState(true);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [isHighThinking, setIsHighThinking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'chatSessions'), where('userId', '==', user.uid));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const loadedSessions = snapshot.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        })) as ChatSession[];

        loadedSessions.sort(
          (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        );

        setSessions(loadedSessions);
        setActiveSessionId((prev) => {
          if (prev && loadedSessions.some((s) => s.id === prev)) return prev;
          return loadedSessions.length > 0 ? loadedSessions[0].id : null;
        });
      },
      (error) => {
        console.error('Error loading chat sessions:', error);
        setErrorMsg('Unable to load your chat history. Please refresh and try again.');
      }
    );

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

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const loadedMessages = snapshot.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        })) as ChatMessage[];

        loadedMessages.sort(
          (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        );

        setMessages(loadedMessages);
      },
      (error) => {
        console.error('Error loading chat messages:', error);
        setErrorMsg('Unable to sync messages for this chat. Please try again.');
      }
    );

    return () => unsubscribe();
  }, [activeSessionId, user]);

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isLoading]);

  // Auto-resize composer textarea cleanly up to max height
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [input]);

  const createNewSession = async () => {
    if (!user) return;
    setErrorMsg(null);
    try {
      const docRef = await addDoc(collection(db, 'chatSessions'), {
        userId: user.uid,
        title: 'New Chat',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      setActiveSessionId(docRef.id);
      setIsMobileSidebarOpen(false);
      textareaRef.current?.focus();
    } catch (error) {
      console.error('Error creating session', error);
      setErrorMsg('Could not start a new chat. Please try again.');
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
      await Promise.all(
        snapshot.docs.map((messageDoc) => deleteDoc(doc(db, 'chatMessages', messageDoc.id)))
      );

      if (activeSessionId === sessionId) {
        const remainingSessions = sessions.filter((s) => s.id !== sessionId);
        setActiveSessionId(remainingSessions.length > 0 ? remainingSessions[0].id : null);
      }
    } catch (error) {
      console.error('Error deleting session:', error);
    }
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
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
        } else if (height > MAX_SIZE) {
          width *= MAX_SIZE / height;
          height = MAX_SIZE;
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
    e.target.value = '';
  };

  const handleCopyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMessageId(id);
      setTimeout(() => {
        setCopiedMessageId((prev) => (prev === id ? null : prev));
      }, 2000);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  const sendMessage = async (overridePrompt?: string) => {
    const rawText = typeof overridePrompt === 'string' ? overridePrompt : input;
    const userMessage = rawText.trim();
    const currentImage = typeof overridePrompt === 'string' ? null : selectedImage;

    if ((!userMessage && !currentImage) || isLoading || !user) return;

    let currentSessionId = activeSessionId;
    const currentThinking = isHighThinking;

    if (typeof overridePrompt !== 'string') {
      setInput('');
      setSelectedImage(null);
    }
    setErrorMsg(null);
    setIsLoading(true);

    try {
      if (!currentSessionId) {
        const docRef = await addDoc(collection(db, 'chatSessions'), {
          userId: user.uid,
          title: userMessage
            ? userMessage.substring(0, 32) + (userMessage.length > 32 ? '...' : '')
            : 'Image Analysis',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        currentSessionId = docRef.id;
        setActiveSessionId(currentSessionId);
      }

      const messageData: Record<string, any> = {
        chatId: currentSessionId,
        userId: user.uid,
        role: 'user',
        content: userMessage || (currentImage ? 'Analyze this image' : ''),
        isThinking: currentThinking,
        createdAt: new Date().toISOString(),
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

      const historyContents: Array<{ role: 'user' | 'model'; parts: any[] }> = [];
      for (const m of messages) {
        const text = (m.content || '').trim();
        if (!text || text.startsWith('I ran into a problem generating that response.')) {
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
            mimeType,
          },
        });
      }

      const lastHistory = historyContents[historyContents.length - 1];
      if (lastHistory && lastHistory.role === 'user') {
        lastHistory.parts.push(...currentParts);
      } else {
        historyContents.push({
          role: 'user',
          parts: currentParts,
        });
      }

      const response = await generateAIContent({
        contents: historyContents,
        systemInstruction: context,
        thinkingLevel: currentThinking ? 'HIGH' : 'LOW',
      });

      const aiResponse = response.text || 'I am not sure how to respond to that.';

      await addDoc(collection(db, 'chatMessages'), {
        chatId: currentSessionId,
        userId: user.uid,
        role: 'assistant',
        content: aiResponse,
        createdAt: new Date().toISOString(),
      });

      const session = sessions.find((s) => s.id === currentSessionId);
      const shouldUpdateTitle =
        !session || session.title === 'New Chat' || messages.length === 0;

      await updateDoc(doc(db, 'chatSessions', currentSessionId), {
        updatedAt: new Date().toISOString(),
      }).catch(() => {});

      if (shouldUpdateTitle && currentSessionId) {
        const sessionToTitle = currentSessionId;
        const fallbackTitle = userMessage
          ? userMessage.substring(0, 36) + (userMessage.length > 36 ? '...' : '')
          : 'Image Analysis';

        void (async () => {
          try {
            const titleResponse = await generateAIContent({
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: `Generate a very short, 3-5 word title for a chat that starts with this: "${userMessage || 'Image Analysis'}". Output ONLY the title.`,
                    },
                  ],
                },
              ],
              thinkingLevel: 'LOW',
            });
            const newTitle =
              titleResponse.text?.trim().replace(/^"|"$/g, '') || fallbackTitle;
            await updateDoc(doc(db, 'chatSessions', sessionToTitle), {
              title: newTitle,
              updatedAt: new Date().toISOString(),
            });
          } catch {
            await updateDoc(doc(db, 'chatSessions', sessionToTitle), {
              title: fallbackTitle,
              updatedAt: new Date().toISOString(),
            }).catch(() => {});
          }
        })();
      }
    } catch (error) {
      console.error('AI Error:', error);
      const errText = error instanceof Error ? error.message : String(error);
      let persistedError = false;
      if (currentSessionId) {
        try {
          await addDoc(collection(db, 'chatMessages'), {
            chatId: currentSessionId,
            userId: user.uid,
            role: 'assistant',
            content: `I ran into a problem generating that response. ${errText}`,
            createdAt: new Date().toISOString(),
          });
          persistedError = true;
        } catch {
          persistedError = false;
        }
      }
      if (!persistedError) {
        setErrorMsg(errText);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const activeSession = sessions.find((s) => s.id === activeSessionId);
  const firstName = profile?.displayName?.trim().split(/\s+/)[0] || '';
  const sampleCourse = courses.length > 0 ? courses[courses.length - 1]?.code : '';
  const departmentLabel = profile?.department || 'my coursework';
  const targetCgpaLabel = (profile?.targetCGPA ?? 4.5).toFixed(2);

  const starterPrompts = [
    {
      icon: BookOpen,
      title: 'Break down a tough concept',
      subtitle: sampleCourse ? `Step-by-step explanation for ${sampleCourse}` : `Clear intuition in ${departmentLabel}`,
      prompt: sampleCourse
        ? `Explain the core foundational concepts of ${sampleCourse} with clear examples and common exam pitfalls.`
        : `Help me understand a core topic in ${departmentLabel}. Walk through the intuition step by step, then give me a worked example.`,
    },
    {
      icon: HelpCircle,
      title: 'Quiz me with practice questions',
      subtitle: 'Active recall with instant feedback',
      prompt: sampleCourse
        ? `Give me 5 progressive practice questions on ${sampleCourse} (from easy to exam-level) and wait for my answers or walk through solutions.`
        : `Create a 5-question active recall quiz for a ${profile?.level || 'university'} ${departmentLabel} student and include detailed explanations.`,
    },
    {
      icon: Calendar,
      title: 'Build a focused study plan',
      subtitle: 'Weekly breakdown for upcoming exams',
      prompt: `Build a practical 7-day study schedule tailored for a ${profile?.level || ''} ${departmentLabel} student balancing multiple courses and revision.`,
    },
    {
      icon: Target,
      title: 'Plan my CGPA strategy',
      subtitle: `Map the grades needed for ${targetCgpaLabel}`,
      prompt: `Looking at my current academic record, what GPA strategy and unit focus do I need this semester to stay on track for a ${targetCgpaLabel} CGPA?`,
    },
  ];

  const formatSessionDate = (isoString: string) => {
    const date = new Date(isoString);
    const now = new Date();
    const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  };

  return (
    <div className="h-full w-full flex bg-white relative overflow-hidden">
      {/* Mobile History Drawer Backdrop */}
      {isMobileSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/30 backdrop-blur-[1px] md:hidden"
          onClick={() => setIsMobileSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* History Sidebar */}
      <aside
        className={`
          fixed inset-y-0 left-0 z-50 w-72 max-w-[82vw] bg-slate-50/80 border-r border-slate-200 flex flex-col
          transition-all duration-200 ease-out md:relative md:translate-x-0 shrink-0
          ${isMobileSidebarOpen ? 'translate-x-0 shadow-2xl bg-white' : '-translate-x-full'}
          ${isDesktopSidebarOpen ? 'md:w-72' : 'md:w-0 md:border-r-0 md:overflow-hidden'}
        `}
      >
        <div className="p-4 border-b border-slate-200/80 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={createNewSession}
            className="flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>New Chat</span>
          </button>
          <button
            type="button"
            onClick={() => setIsMobileSidebarOpen(false)}
            className="md:hidden p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 rounded-lg transition-colors"
            aria-label="Close chat history"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-4 pt-4 pb-2 shrink-0">
          <p className="text-xs font-semibold text-slate-400 tracking-wide">Recent Conversations</p>
        </div>

        <div className="flex-1 overflow-y-auto px-2.5 pb-4 space-y-1 custom-scrollbar">
          {sessions.length === 0 ? (
            <div className="px-3 py-8 text-center">
              <p className="text-xs text-slate-400 leading-relaxed">
                Your study threads will appear here once you start a conversation.
              </p>
            </div>
          ) : (
            sessions.map((session) => {
              const isActive = activeSessionId === session.id;
              return (
                <div key={session.id} className="relative group">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSessionId(session.id);
                      setIsMobileSidebarOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2.5 pr-9 rounded-xl transition-colors flex items-start gap-2.5 cursor-pointer ${
                      isActive
                        ? 'bg-white border border-slate-200 text-slate-900 shadow-2xs'
                        : 'border border-transparent text-slate-600 hover:bg-slate-200/50 hover:text-slate-900'
                    }`}
                  >
                    <MessageSquare
                      className={`h-4 w-4 shrink-0 mt-0.5 ${
                        isActive ? 'text-indigo-600' : 'text-slate-400'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className={`text-sm truncate ${isActive ? 'font-semibold' : 'font-medium'}`}>
                        {session.title}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                        {formatSessionDate(session.updatedAt)}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => deleteSession(e, session.id)}
                    className="absolute right-2 top-3 p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg opacity-100 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 transition-all cursor-pointer"
                    title="Delete chat"
                    aria-label={`Delete ${session.title}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Main Chat Workspace */}
      <div className="flex-1 flex flex-col h-full min-w-0 bg-white">
        {/* Top Bar */}
        <header className="h-14 sm:h-16 px-4 sm:px-6 border-b border-slate-200/80 flex items-center justify-between gap-4 shrink-0 bg-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              className="md:hidden p-2 -ml-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
              aria-label="Open chat history"
            >
              <Menu className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => setIsDesktopSidebarOpen((prev) => !prev)}
              className="hidden md:inline-flex p-2 -ml-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              aria-label={isDesktopSidebarOpen ? 'Hide chat history' : 'Show chat history'}
              title={isDesktopSidebarOpen ? 'Hide chat history' : 'Show chat history'}
            >
              {isDesktopSidebarOpen ? (
                <PanelLeftClose className="h-5 w-5" />
              ) : (
                <PanelLeftOpen className="h-5 w-5" />
              )}
            </button>

            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-8 w-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                <AISparklesIcon className="h-4 w-4" />
              </div>
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="font-semibold text-slate-900 text-sm sm:text-base whitespace-nowrap shrink-0">
                  GradePro AI
                </h1>
                {activeSession && activeSession.title !== 'New Chat' && (
                  <>
                    <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                      /
                    </span>
                    <span className="text-sm text-slate-500 truncate hidden sm:inline max-w-[240px] lg:max-w-[360px]">
                      {activeSession.title}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={createNewSession}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200/70 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>New Chat</span>
            </button>
          </div>
        </header>

        {/* Scrollable Message Thread */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-10 py-6 custom-scrollbar">
          <div className="max-w-3xl mx-auto">
            {messages.length === 0 && !isLoading ? (
              <div className="min-h-[55vh] flex flex-col items-center justify-center py-6">
                <div className="w-full max-w-2xl space-y-8">
                  <div className="text-center space-y-3">
                    <div className="h-14 w-14 mx-auto rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
                      <AISparklesIcon className="h-7 w-7" />
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                      {firstName ? `Ready to study, ${firstName}?` : 'What are we studying today?'}
                    </h2>
                    <p className="text-sm sm:text-base text-slate-500 max-w-md mx-auto leading-relaxed">
                      Ask about coursework, upload lecture notes or problem sets, or plan your path to a stronger semester.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {starterPrompts.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.title}
                          type="button"
                          onClick={() => sendMessage(item.prompt)}
                          className="group text-left p-4 rounded-2xl bg-slate-50/70 hover:bg-indigo-50/60 border border-slate-200 hover:border-indigo-200 transition-all cursor-pointer flex items-start gap-3"
                        >
                          <div className="p-2 rounded-xl bg-white border border-slate-200/80 text-indigo-600 group-hover:border-indigo-200 shrink-0 mt-0.5 transition-colors">
                            <Icon className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 group-hover:text-indigo-700 transition-colors">
                              {item.title}
                            </p>
                            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                              {item.subtitle}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-6 sm:space-y-7 pb-4">
                {messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const isCopied = copiedMessageId === msg.id;

                  if (isUser) {
                    return (
                      <div key={msg.id} className="flex justify-end">
                        <div className="max-w-[85%] sm:max-w-[75%] space-y-2">
                          {msg.imageUrl && (
                            <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-50 ml-auto w-fit">
                              <img
                                src={msg.imageUrl}
                                alt="Uploaded attachment"
                                className="max-h-60 w-auto object-contain"
                                referrerPolicy="no-referrer"
                              />
                            </div>
                          )}
                          <div className="bg-indigo-600 text-white px-4 sm:px-5 py-3 rounded-2xl rounded-tr-sm text-sm sm:text-[15px] leading-relaxed shadow-2xs break-words whitespace-pre-wrap">
                            {msg.content}
                            {msg.isThinking && (
                              <div className="mt-1.5 pt-1.5 border-t border-white/15 text-[11px] text-indigo-100 flex items-center gap-1.5">
                                <Brain className="h-3.5 w-3.5" />
                                <span>Deep Think</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={msg.id} className="flex items-start gap-3 sm:gap-4 group">
                      <div className="h-8 w-8 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0 mt-0.5">
                        <AISparklesIcon className="h-4 w-4" />
                      </div>
                      <div className="flex-1 min-w-0 space-y-2">
                        <div className="prose prose-slate prose-sm sm:prose-base max-w-none prose-p:leading-relaxed prose-headings:font-semibold prose-headings:text-slate-900 prose-pre:bg-slate-900 prose-pre:text-slate-100 prose-pre:rounded-xl prose-code:text-indigo-700 prose-code:bg-indigo-50/70 prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-code:before:content-none prose-code:after:content-none prose-a:text-indigo-600 hover:prose-a:text-indigo-500">
                          <ReactMarkdown>{msg.content}</ReactMarkdown>
                        </div>
                        <div className="flex items-center gap-2 pt-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => handleCopyMessage(msg.id, msg.content)}
                            className="inline-flex items-center gap-1.5 px-2 py-1 text-xs font-medium text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                            aria-label="Copy response"
                          >
                            {isCopied ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                <span className="text-emerald-600">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {isLoading && (
                  <div className="flex items-center gap-3 sm:gap-4">
                    <div className="h-8 w-8 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                      <AISparklesIcon className="h-4 w-4 animate-pulse" />
                    </div>
                    <div className="flex items-center gap-2 text-sm text-slate-500">
                      <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                      <span>{isHighThinking ? 'Reasoning deeply...' : 'Thinking...'}</span>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>
        </div>

        {/* Docked Composer */}
        <div className="shrink-0 bg-white border-t border-slate-100 px-3.5 sm:px-6 lg:px-10 pt-3 pb-3.5 sm:pb-5">
          <div className="max-w-3xl mx-auto">
            {errorMsg && (
              <div className="mb-3 flex items-center justify-between gap-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium px-4 py-2.5 rounded-xl">
                <span>{errorMsg}</span>
                <button
                  type="button"
                  onClick={() => setErrorMsg(null)}
                  className="text-rose-500 hover:text-rose-700 p-0.5 cursor-pointer"
                  aria-label="Dismiss error"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            <AnimatePresence>
              {selectedImage && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.96 }}
                  className="mb-3 flex items-center gap-3 bg-slate-50 border border-slate-200 rounded-xl p-2 w-fit"
                >
                  <div className="relative h-12 w-12 rounded-lg overflow-hidden bg-white border border-slate-200">
                    <img
                      src={selectedImage}
                      alt="Selected preview"
                      className="h-full w-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <div className="pr-2">
                    <p className="text-xs font-medium text-slate-700">Image attached</p>
                    <button
                      type="button"
                      onClick={() => setSelectedImage(null)}
                      className="text-xs text-rose-600 hover:text-rose-700 font-medium cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="bg-slate-50 border border-slate-200 rounded-2xl flex flex-col focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/15 focus-within:bg-white transition-all duration-150">
              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder="Ask a question, paste notes, or upload a problem..."
                disabled={isLoading}
                className="w-full resize-none px-4 sm:px-5 pt-3.5 pb-2 bg-transparent text-slate-900 placeholder-slate-400 outline-none disabled:opacity-50 text-sm sm:text-[15px] leading-relaxed max-h-40 custom-scrollbar"
              />
              <div className="flex items-center justify-between gap-2 px-3 pb-2.5 pt-1">
                <div className="flex items-center gap-1.5">
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleImageSelect}
                    accept="image/*"
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer"
                    title="Attach image"
                    aria-label="Attach image"
                  >
                    <ImageIcon className="h-4 w-4" />
                    <span className="hidden sm:inline">Attach</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsHighThinking(!isHighThinking)}
                    aria-pressed={isHighThinking}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-xl border transition-colors cursor-pointer ${
                      isHighThinking
                        ? 'text-indigo-700 bg-indigo-50 border-indigo-200 hover:bg-indigo-100/80'
                        : 'text-slate-600 border-transparent hover:text-slate-900 hover:bg-slate-200/60'
                    }`}
                    title="Toggle deeper reasoning for complex problems"
                  >
                    <Brain className="h-4 w-4" />
                    <span>Deep Think</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => sendMessage()}
                  disabled={(!input.trim() && !selectedImage) || isLoading}
                  aria-label="Send message"
                  className={`h-9 w-9 rounded-xl flex items-center justify-center transition-all shrink-0 ${
                    (!input.trim() && !selectedImage) || isLoading
                      ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                      : 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-2xs active:scale-95 cursor-pointer'
                  }`}
                >
                  {isLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ArrowUp className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
            <p className="text-center mt-2 text-[11px] text-slate-400">
              GradePro AI can make mistakes. Consider verifying important academic information.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
