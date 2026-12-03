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
import { db } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { generateAIContent } from '../utils/aiClient';
import {
  buildStarterPrompts,
  buildStudentAIContext,
  deriveConversationTitle,
} from '../utils/aiContext';
import ReactMarkdown from 'react-markdown';
import {
  ArrowUp,
  Loader2,
  Plus,
  X,
  History,
  Trash2,
  MessageSquare,
  Brain,
  Copy,
  Check,
  Maximize2,
  ChevronLeft,
  BookOpen,
  HelpCircle,
  Target,
} from 'lucide-react';
import { AISparklesIcon } from './AISparklesIcon';
import { ChatSession, ChatMessage } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { useLocation, useNavigate } from 'react-router-dom';

export default function FloatingAIChat() {
  const { user, profile } = useAuth();
  const { semesters, courses } = useData();
  const location = useLocation();
  const navigate = useNavigate();

  const [isOpen, setIsOpen] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isHighThinking, setIsHighThinking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const pendingSessionIdRef = useRef<string | null>(null);

  const isVisible = ['/dashboard', '/semesters'].some((path) =>
    location.pathname.startsWith(path)
  );

  // Close panel if navigating away from routes where widget is visible
  useEffect(() => {
    if (!isVisible && isOpen) {
      setIsOpen(false);
      setShowHistory(false);
    }
  }, [isVisible, isOpen]);

  // Listen to saved chat sessions while widget is open, never auto-selecting an old session
  useEffect(() => {
    if (!user || !isOpen || !isVisible) return;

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
          if (!prev) return null;
          if (loadedSessions.some((s) => s.id === prev)) {
            if (pendingSessionIdRef.current === prev) {
              pendingSessionIdRef.current = null;
            }
            return prev;
          }
          if (pendingSessionIdRef.current === prev) {
            return prev;
          }
          return null;
        });
      },
      (error) => {
        console.error('Error fetching sessions:', error);
        setErrorMsg('Unable to load your conversation history.');
      }
    );

    return () => unsubscribe();
  }, [user, isOpen, isVisible]);

  // Listen to messages only when an active saved session is selected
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
        console.error('Error fetching messages:', error);
        setErrorMsg('Unable to sync messages for this conversation.');
      }
    );

    return () => unsubscribe();
  }, [activeSessionId, isOpen, isVisible, user]);

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isLoading]);

  // Auto-resize composer textarea cleanly up to 128px
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [input]);

  // Focus composer when opening into new conversation view
  useEffect(() => {
    if (isOpen && !showHistory) {
      const timer = setTimeout(() => textareaRef.current?.focus(), 120);
      return () => clearTimeout(timer);
    }
  }, [isOpen, showHistory, activeSessionId]);

  const openNewConversationPanel = () => {
    pendingSessionIdRef.current = null;
    setActiveSessionId(null);
    setMessages([]);
    setShowHistory(false);
    setErrorMsg(null);
    setIsOpen(true);
  };

  const handleToggleOpen = () => {
    if (isOpen) {
      setIsOpen(false);
      setShowHistory(false);
    } else {
      openNewConversationPanel();
    }
  };

  const startNewDraft = () => {
    pendingSessionIdRef.current = null;
    setActiveSessionId(null);
    setMessages([]);
    setShowHistory(false);
    setErrorMsg(null);
    setTimeout(() => textareaRef.current?.focus(), 0);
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
        pendingSessionIdRef.current = null;
        setActiveSessionId(null);
        setMessages([]);
      }
    } catch (error) {
      console.error('Error deleting session:', error);
      setErrorMsg('Could not delete conversation.');
    }
  };

  const handleCopyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMessageId(id);
      setTimeout(() => {
        setCopiedMessageId((prev) => (prev === id ? null : prev));
      }, 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleSend = async (overridePrompt?: string) => {
    const rawText = typeof overridePrompt === 'string' ? overridePrompt : input;
    const userMessage = rawText.trim();
    if (!userMessage || isLoading || !user) return;

    let currentSessionId = activeSessionId;
    const currentThinking = isHighThinking;

    if (typeof overridePrompt !== 'string') {
      setInput('');
    }
    setErrorMsg(null);
    setShowHistory(false);
    setIsLoading(true);

    try {
      // Persist new chatSession ONLY when the user actually sends a message
      if (!currentSessionId) {
        const docRef = await addDoc(collection(db, 'chatSessions'), {
          userId: user.uid,
          title: deriveConversationTitle(userMessage),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        currentSessionId = docRef.id;
        pendingSessionIdRef.current = currentSessionId;
        setActiveSessionId(currentSessionId);
      }

      await addDoc(collection(db, 'chatMessages'), {
        chatId: currentSessionId,
        userId: user.uid,
        role: 'user',
        content: userMessage,
        isThinking: currentThinking,
        createdAt: new Date().toISOString(),
      });

      const context = buildStudentAIContext(profile, semesters, courses);

      const historyContents: Array<{ role: 'user' | 'model'; parts: any[] }> = [];
      for (const m of messages) {
        const text = (m.content || '').trim();
        if (
          !text ||
          text.startsWith('Sorry, I encountered an error.') ||
          text.startsWith('I ran into a problem generating that response.')
        ) {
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

      const existingSession = sessions.find((s) => s.id === currentSessionId);
      const needsTitle = !existingSession || existingSession.title === 'New Chat';

      await updateDoc(doc(db, 'chatSessions', currentSessionId), {
        ...(needsTitle ? { title: deriveConversationTitle(userMessage) } : {}),
        updatedAt: new Date().toISOString(),
      }).catch(() => {});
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

  if (!user || !isVisible) return null;

  const activeSession = sessions.find((s) => s.id === activeSessionId);
  const starterIconMap = {
    concept: BookOpen,
    quiz: HelpCircle,
    plan: BookOpen,
    cgpa: Target,
  } as const;
  const starterPrompts = buildStarterPrompts(profile, semesters, courses)
    .filter((item) => item.key !== 'plan')
    .map((item) => ({
      ...item,
      icon: starterIconMap[item.key],
    }));

  const formatSessionDate = (isoString: string) => {
    const date = new Date(isoString);
    const now = new Date();
    const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays <= 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  };

  return (
    <div className="fixed bottom-4 right-3 sm:bottom-6 sm:right-6 z-50 flex flex-col items-end">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 16 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="mb-3 w-[min(420px,calc(100vw-1.5rem))] h-[min(620px,calc(100dvh-6.5rem))] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
            role="dialog"
            aria-label="GradePro AI Assistant"
          >
            {/* Refined Top Bar */}
            <header className="px-4 py-3 bg-white border-b border-slate-200/80 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-8 w-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                  <AISparklesIcon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-slate-900 leading-tight whitespace-nowrap">
                    GradePro AI
                  </h2>
                  <p className="text-[11px] text-slate-500 truncate">
                    {showHistory
                      ? 'Conversation history'
                      : activeSession
                      ? activeSession.title
                      : 'New conversation'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {(activeSessionId || showHistory) && (
                  <button
                    type="button"
                    onClick={startNewDraft}
                    className="p-2 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                    title="New conversation"
                    aria-label="Start new conversation"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowHistory((prev) => !prev)}
                  className={`p-2 rounded-lg transition-colors cursor-pointer ${
                    showHistory
                      ? 'bg-indigo-50 text-indigo-600'
                      : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                  title={showHistory ? 'Back to chat' : 'Conversation history'}
                  aria-label={showHistory ? 'Back to chat' : 'Conversation history'}
                  aria-pressed={showHistory}
                >
                  <History className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    setShowHistory(false);
                    navigate('/ai-chat');
                  }}
                  className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                  title="Open full workspace"
                  aria-label="Open full GradePro AI workspace"
                >
                  <Maximize2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    setShowHistory(false);
                  }}
                  className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                  title="Close"
                  aria-label="Close GradePro AI"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </header>

            {/* Body Viewport (Chat or Slide-Over History) */}
            <div className="flex-1 relative overflow-hidden flex flex-col bg-white">
              {/* Scrollable Message Thread / New Conversation State */}
              <div className="flex-1 overflow-y-auto px-4 py-4 custom-scrollbar">
                {messages.length === 0 && !isLoading ? (
                  <div className="h-full flex flex-col justify-center py-2">
                    <div className="space-y-5">
                      <div className="text-center space-y-2">
                        <div className="h-11 w-11 mx-auto rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
                          <AISparklesIcon className="h-5 w-5" />
                        </div>
                        <h3 className="text-lg font-bold text-slate-900 tracking-tight">
                          What are we working on?
                        </h3>
                        <p className="text-xs text-slate-500 max-w-[270px] mx-auto leading-relaxed">
                          Ask about coursework, exam prep, or your GPA strategy. Saved only once you send.
                        </p>
                      </div>

                      <div className="space-y-2">
                        {starterPrompts.map((item) => {
                          const Icon = item.icon;
                          return (
                            <button
                              key={item.title}
                              type="button"
                              onClick={() => handleSend(item.prompt)}
                              className="w-full group text-left p-3 rounded-xl bg-slate-50/80 hover:bg-indigo-50/60 border border-slate-200/90 hover:border-indigo-200 transition-colors cursor-pointer flex items-start gap-3"
                            >
                              <div className="p-1.5 rounded-lg bg-white border border-slate-200/80 text-indigo-600 group-hover:border-indigo-200 shrink-0 mt-0.5 transition-colors">
                                <Icon className="h-3.5 w-3.5" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-900 group-hover:text-indigo-700 transition-colors">
                                  {item.title}
                                </p>
                                <p className="text-[11px] text-slate-500 mt-0.5 truncate">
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
                  <div className="space-y-4">
                    {messages.map((msg) => {
                      const isUser = msg.role === 'user';
                      const isCopied = copiedMessageId === msg.id;

                      if (isUser) {
                        return (
                          <div key={msg.id} className="flex justify-end">
                            <div className="max-w-[85%] bg-indigo-600 text-white px-3.5 py-2.5 rounded-2xl rounded-tr-sm text-sm leading-relaxed shadow-2xs break-words whitespace-pre-wrap">
                              {msg.content}
                              {msg.isThinking && (
                                <div className="mt-1.5 pt-1 border-t border-white/15 text-[11px] text-indigo-100 flex items-center gap-1">
                                  <Brain className="h-3 w-3" />
                                  <span>Deep Think</span>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div key={msg.id} className="flex items-start gap-2.5 group">
                          <div className="h-7 w-7 rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0 mt-0.5">
                            <AISparklesIcon className="h-3.5 w-3.5" />
                          </div>
                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="prose prose-slate prose-sm max-w-none prose-p:leading-relaxed prose-headings:font-semibold prose-headings:text-slate-900 prose-pre:bg-slate-900 prose-pre:text-slate-100 prose-pre:rounded-xl prose-code:text-indigo-700 prose-code:bg-indigo-50/70 prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-code:before:content-none prose-code:after:content-none prose-a:text-indigo-600 hover:prose-a:text-indigo-500">
                              <ReactMarkdown>{msg.content}</ReactMarkdown>
                            </div>
                            <div className="flex items-center opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                              <button
                                type="button"
                                onClick={() => handleCopyMessage(msg.id, msg.content)}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                                aria-label="Copy response"
                              >
                                {isCopied ? (
                                  <>
                                    <Check className="h-3 w-3 text-emerald-600" />
                                    <span className="text-emerald-600">Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" />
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
                      <div className="flex items-center gap-2.5">
                        <div className="h-7 w-7 rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                          <AISparklesIcon className="h-3.5 w-3.5 animate-pulse" />
                        </div>
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                          <span>{isHighThinking ? 'Reasoning deeply...' : 'Thinking...'}</span>
                        </div>
                      </div>
                    )}
                    <div ref={messagesEndRef} />
                  </div>
                )}
              </div>

              {/* Docked Composer */}
              <div className="shrink-0 bg-white border-t border-slate-100 px-3.5 pt-2.5 pb-3">
                {errorMsg && (
                  <div className="mb-2 flex items-center justify-between gap-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium px-3 py-2 rounded-xl">
                    <span className="truncate">{errorMsg}</span>
                    <button
                      type="button"
                      onClick={() => setErrorMsg(null)}
                      className="text-rose-500 hover:text-rose-700 p-0.5 shrink-0 cursor-pointer"
                      aria-label="Dismiss error"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                <div className="bg-slate-50 border border-slate-200 rounded-2xl flex flex-col focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/15 focus-within:bg-white transition-all duration-150">
                  <textarea
                    ref={textareaRef}
                    rows={1}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSend();
                      }
                    }}
                    placeholder="Ask GradePro AI anything..."
                    disabled={isLoading}
                    className="w-full resize-none px-3.5 pt-2.5 pb-1.5 bg-transparent text-slate-900 placeholder-slate-400 outline-none disabled:opacity-50 text-sm leading-relaxed max-h-32 custom-scrollbar"
                  />
                  <div className="flex items-center justify-between gap-2 px-2.5 pb-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setIsHighThinking((prev) => !prev)}
                      aria-pressed={isHighThinking}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        isHighThinking
                          ? 'text-indigo-700 bg-indigo-50 border-indigo-200 hover:bg-indigo-100/80'
                          : 'text-slate-600 border-transparent hover:text-slate-900 hover:bg-slate-200/60'
                      }`}
                      title="Toggle deeper reasoning for complex problems"
                    >
                      <Brain className="h-3.5 w-3.5" />
                      <span>Deep Think</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSend()}
                      disabled={!input.trim() || isLoading}
                      aria-label="Send message"
                      className={`h-8 w-8 rounded-xl flex items-center justify-center transition-all shrink-0 ${
                        !input.trim() || isLoading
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
              </div>

              {/* Slide-Over History Overlay (Compositor-Only Transform + Opacity) */}
              <AnimatePresence>
                {showHistory && (
                  <motion.div
                    initial={{ opacity: 0, x: 24 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 24 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute inset-0 z-20 bg-slate-50 flex flex-col"
                  >
                    <div className="px-4 py-3 bg-white border-b border-slate-200/80 flex items-center justify-between gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setShowHistory(false)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 py-1 px-1.5 -ml-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="h-4 w-4" />
                        <span>Back to chat</span>
                      </button>
                      <button
                        type="button"
                        onClick={startNewDraft}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>New Chat</span>
                      </button>
                    </div>

                    <div className="flex-1 overflow-y-auto p-3 space-y-1.5 custom-scrollbar">
                      {sessions.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center text-center px-6 py-10">
                          <div className="h-10 w-10 rounded-xl bg-white border border-slate-200 text-slate-400 flex items-center justify-center mb-3">
                            <MessageSquare className="h-5 w-5" />
                          </div>
                          <p className="text-sm font-semibold text-slate-800">
                            No saved conversations yet
                          </p>
                          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                            Conversations appear here automatically once you send a message.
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
                                  pendingSessionIdRef.current = null;
                                  setActiveSessionId(session.id);
                                  setShowHistory(false);
                                }}
                                className={`w-full text-left px-3 py-2.5 pr-9 rounded-xl transition-colors flex items-start gap-2.5 cursor-pointer ${
                                  isActive
                                    ? 'bg-white border border-indigo-200 text-slate-900 shadow-2xs'
                                    : 'bg-white/70 hover:bg-white border border-slate-200/70 text-slate-700'
                                }`}
                              >
                                <MessageSquare
                                  className={`h-4 w-4 shrink-0 mt-0.5 ${
                                    isActive ? 'text-indigo-600' : 'text-slate-400'
                                  }`}
                                />
                                <div className="min-w-0 flex-1">
                                  <p
                                    className={`text-xs truncate ${
                                      isActive ? 'font-semibold text-slate-900' : 'font-medium'
                                    }`}
                                  >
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
                                className="absolute right-2 top-2.5 p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-all cursor-pointer"
                                title="Delete conversation"
                                aria-label={`Delete ${session.title}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Launcher Button */}
      <motion.button
        id="tour-ai-button"
        type="button"
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={handleToggleOpen}
        aria-label={isOpen ? 'Close GradePro AI' : 'Open GradePro AI'}
        className={`h-12 w-12 sm:h-14 sm:w-14 rounded-full flex items-center justify-center shadow-xl transition-colors duration-200 cursor-pointer ${
          isOpen
            ? 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
            : 'bg-indigo-600 text-white hover:bg-indigo-700'
        }`}
      >
        {isOpen ? (
          <X className="h-5 w-5 sm:h-6 sm:w-6" />
        ) : (
          <AISparklesIcon className="h-5 w-5 sm:h-6 sm:w-6" />
        )}
      </motion.button>
    </div>
  );
}
