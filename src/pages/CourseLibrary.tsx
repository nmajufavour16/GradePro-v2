import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { CourseReview, AppMetadata, CourseMaterial, CommunityCourse, CourseReviewReply } from '../types';
import { collection, onSnapshot, addDoc, doc, getDoc, orderBy, query, updateDoc, deleteDoc, arrayUnion, arrayRemove } from 'firebase/firestore';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../firebase';
import { handleFirestoreError } from '../utils/firebaseErrors';
import { OperationType } from '../types';
import { Search, Star, MessageSquare, Sparkles, Users, BookOpen, ExternalLink, FileText, Trash2, X, PlusCircle, Edit2, Heart, MoreVertical, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import { CourseLibrarySkeleton } from '../components/Skeletons';
import { InlineFeedback, FeedbackState } from '../components/InlineFeedback';
import { generateAIContent } from '../utils/aiClient';

export default function CourseLibrary() {
  const { user, profile } = useAuth();
  const [reviews, setReviews] = useState<CourseReview[]>([]);
  const [materials, setMaterials] = useState<CourseMaterial[]>([]);
  const [communityCourses, setCommunityCourses] = useState<CommunityCourse[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCourse, setSelectedCourse] = useState<string | null>(null);
  const [aiTips, setAiTips] = useState<string | null>(null);
  const [isGeneratingTips, setIsGeneratingTips] = useState(false);
  const [metadata, setMetadata] = useState<AppMetadata | null>(null);

  const [isAddingReview, setIsAddingReview] = useState(false);
  const [isAddingMaterial, setIsAddingMaterial] = useState(false);
  const [isAddingCourse, setIsAddingCourse] = useState(false);
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [openMenuReviewId, setOpenMenuReviewId] = useState<string | null>(null);

  const [reviewForm, setReviewForm] = useState({
    rating: 5,
    difficulty: 3,
    comment: '',
    tips: '',
    isAnonymous: false
  });

  const [materialForm, setMaterialForm] = useState({
    title: '',
    type: 'Note' as any,
    url: '',
    description: ''
  });
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);

  const [courseForm, setCourseForm] = useState({
    code: '',
    title: '',
    units: 3
  });

  const [replies, setReplies] = useState<CourseReviewReply[]>([]);
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [deletingReviewId, setDeletingReviewId] = useState<string | null>(null);
  const [replyForms, setReplyForms] = useState<Record<string, string>>({});
  const [showReplyInput, setShowReplyInput] = useState<Record<string, boolean>>({});
  const [initialLoading, setInitialLoading] = useState(true);
  const [isSubmittingCourse, setIsSubmittingCourse] = useState(false);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [replyingReviewId, setReplyingReviewId] = useState<string | null>(null);
  const [likingReviewId, setLikingReviewId] = useState<string | null>(null);
  const [isDeletingItem, setIsDeletingItem] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  useEffect(() => {
    let metaReady = false;
    let reviewsReady = false;
    let materialsReady = false;
    let coursesReady = false;
    const checkLoaded = () => {
      if (metaReady && reviewsReady && materialsReady && coursesReady) {
        setInitialLoading(false);
      }
    };

    const fetchMetadata = async () => {
      try {
        const docRef = doc(db, 'metadata', 'app-config');
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) setMetadata(docSnap.data() as AppMetadata);
      } catch (err) {
        console.error('Error fetching metadata:', err);
      } finally {
        metaReady = true;
        checkLoaded();
      }
    };
    fetchMetadata();

    const unsubReviews = onSnapshot(query(collection(db, 'courseReviews'), orderBy('createdAt', 'desc')), (snapshot) => {
      setReviews(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as CourseReview)));
      reviewsReady = true;
      checkLoaded();
    }, (error) => {
      reviewsReady = true;
      checkLoaded();
      handleFirestoreError(error, OperationType.LIST, 'courseReviews');
    });

    const unsubMaterials = onSnapshot(query(collection(db, 'courseMaterials'), orderBy('createdAt', 'desc')), (snapshot) => {
      setMaterials(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as CourseMaterial)));
      materialsReady = true;
      checkLoaded();
    }, (error) => {
      materialsReady = true;
      checkLoaded();
      handleFirestoreError(error, OperationType.LIST, 'courseMaterials');
    });

    const unsubCourses = onSnapshot(query(collection(db, 'communityCourses'), orderBy('createdAt', 'desc')), (snapshot) => {
      setCommunityCourses(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as CommunityCourse)));
      coursesReady = true;
      checkLoaded();
    }, (error) => {
      coursesReady = true;
      checkLoaded();
      handleFirestoreError(error, OperationType.LIST, 'communityCourses');
    });

    const unsubReplies = onSnapshot(query(collection(db, 'courseReviewReplies'), orderBy('createdAt', 'asc')), (snapshot) => {
      setReplies(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as CourseReviewReply)));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'courseReviewReplies');
    });

    return () => {
      unsubReviews();
      unsubMaterials();
      unsubCourses();
      unsubReplies();
    };
  }, []);

  const generateAITips = async (courseCode: string) => {
    setIsGeneratingTips(true);
    setAiTips(null);
    try {
      const prompt = `
        Provide a comprehensive "Performance Optimization Guide" for the university course code "${courseCode}".
        Include:
        1. Difficulty Rating (1-5) and why.
        2. High-Yield Topics: Which areas usually carry the most marks.
        3. 3 Practical Study Strategies specific to this type of course.
        4. Resource Recommendation: What kind of external resources help (e.g. YouTube channels, specific textbooks).
        
        Use clear headings and professional yet encouraging tone. Use markdown.
      `;
      const result = await generateAIContent({
        contents: prompt,
        thinkingLevel: 'MEDIUM',
      });
      setAiTips(result.text || '');
    } catch (err: any) {
      console.error("AI Tips Error:", err);
      setAiTips(`**Error generating AI Study Plan:** ${err.message || String(err)}`);
    } finally {
      setIsGeneratingTips(false);
    }
  };

  const handleAddReview = async () => {
    if (!selectedCourse || !user) return;
    setIsSubmittingReview(true);
    setFeedback(null);
    try {
      if (editingReviewId) {
        await updateDoc(doc(db, 'courseReviews', editingReviewId), {
          ...reviewForm,
          userName: reviewForm.isAnonymous ? 'Anonymous Student' : profile?.displayName || 'GradePro User',
          updatedAt: new Date().toISOString()
        });
        setFeedback({ type: 'success', message: 'Review updated.' });
      } else {
        await addDoc(collection(db, 'courseReviews'), {
          ...reviewForm,
          courseCode: selectedCourse,
          userId: user.uid,
          userName: reviewForm.isAnonymous ? 'Anonymous Student' : profile?.displayName || 'GradePro User',
          createdAt: new Date().toISOString(),
          likes: []
        });
        setFeedback({ type: 'success', message: 'Review posted to the community.' });
      }
      setIsAddingReview(false);
      setEditingReviewId(null);
      setReviewForm({ rating: 5, difficulty: 3, comment: '', tips: '', isAnonymous: false });
    } catch (err) {
      setFeedback({ type: 'error', message: 'Failed to save review. Please try again.' });
      handleFirestoreError(err, editingReviewId ? OperationType.UPDATE : OperationType.CREATE, 'courseReviews');
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const handleAddMaterial = async () => {
    if (!selectedCourse || !user) return;

    if (!materialForm.url && !selectedFile) {
      setFeedback({ type: 'error', message: 'Please provide a resource URL or upload a file.' });
      return;
    }

    try {
      setIsUploading(true);
      setFeedback(null);
      let fileUrl = materialForm.url;

      if (selectedFile) {
        const fileRef = ref(storage, `courseMaterials/${selectedCourse}/${Date.now()}_${selectedFile.name}`);
        const uploadTask = uploadBytesResumable(fileRef, selectedFile);

        await new Promise((resolve, reject) => {
          uploadTask.on(
            'state_changed',
            (snapshot) => {
              const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
              setUploadProgress(progress);
            },
            (error) => {
              console.error('Upload failed:', error);
              reject(error);
            },
            async () => {
              const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
              fileUrl = downloadURL;
              resolve(null);
            }
          );
        });
      }

      await addDoc(collection(db, 'courseMaterials'), {
        ...materialForm,
        url: fileUrl,
        courseCode: selectedCourse,
        userId: user.uid,
        userName: profile?.displayName || 'GradePro User',
        createdAt: new Date().toISOString()
      });
      setIsAddingMaterial(false);
      setMaterialForm({ title: '', type: 'Note', url: '', description: '' });
      setSelectedFile(null);
      setUploadProgress(0);
      setFeedback({ type: 'success', message: 'Study material shared with the community.' });
    } catch (err: any) {
      console.error(err);
      if (err.message && err.message.includes('unauthorized')) {
        setFeedback({ type: 'error', message: 'Upload failed due to Storage security rules.' });
      } else {
        setFeedback({ type: 'error', message: 'Failed to share study material. Please try again.' });
        handleFirestoreError(err, OperationType.CREATE, 'courseMaterials');
      }
    } finally {
      setIsUploading(false);
    }
  };

  const handleAddCourse = async () => {
    if (!user) return;
    setIsSubmittingCourse(true);
    setFeedback(null);
    try {
      if (editingCourseId) {
        await updateDoc(doc(db, 'communityCourses', editingCourseId), {
          ...courseForm,
          code: courseForm.code.trim().toUpperCase(),
          updatedAt: new Date().toISOString()
        });
        setFeedback({ type: 'success', message: `${courseForm.code.toUpperCase()} listing updated.` });
      } else {
        await addDoc(collection(db, 'communityCourses'), {
          ...courseForm,
          code: courseForm.code.trim().toUpperCase(),
          institution: profile?.institution,
          department: profile?.department,
          addedBy: user.uid,
          createdAt: new Date().toISOString()
        });
        setFeedback({ type: 'success', message: `${courseForm.code.toUpperCase()} published to the library.` });
      }
      setIsAddingCourse(false);
      setEditingCourseId(null);
      setCourseForm({ code: '', title: '', units: 3 });
    } catch (err) {
      setFeedback({ type: 'error', message: 'Failed to save course listing. Please try again.' });
      handleFirestoreError(err, editingCourseId ? OperationType.UPDATE : OperationType.CREATE, 'communityCourses');
    } finally {
      setIsSubmittingCourse(false);
    }
  };

  const [deleteConfirm, setDeleteConfirm] = useState<{ id: string, type: 'review' | 'reply' | 'course' } | null>(null);

  const performDelete = async () => {
    if (!deleteConfirm) return;
    const { id, type } = deleteConfirm;
    setIsDeletingItem(true);
    setFeedback(null);

    if (type === 'course') {
      try {
        await deleteDoc(doc(db, 'communityCourses', id));
        setDeleteConfirm(null);
        setSelectedCourse(null);
        setFeedback({ type: 'success', message: 'Course listing removed.' });
      } catch (err) {
        setFeedback({ type: 'error', message: 'Failed to remove course listing.' });
        handleFirestoreError(err, OperationType.DELETE, `communityCourses/${id}`);
      } finally {
        setIsDeletingItem(false);
      }
    } else if (type === 'review') {
      setDeletingReviewId(id);
      try {
        await deleteDoc(doc(db, 'courseReviews', id));
        setDeleteConfirm(null);
        setIsAddingReview(false);
        setEditingReviewId(null);
        setReviewForm({ rating: 5, difficulty: 3, comment: '', tips: '', isAnonymous: false });
        setFeedback({ type: 'success', message: 'Review deleted.' });
      } catch (err) {
        setFeedback({ type: 'error', message: 'Failed to delete review.' });
        handleFirestoreError(err, OperationType.DELETE, `courseReviews/${id}`);
      } finally {
        setDeletingReviewId(null);
        setIsDeletingItem(false);
      }
    } else if (type === 'reply') {
      try {
        await deleteDoc(doc(db, 'courseReviewReplies', id));
        setDeleteConfirm(null);
        setFeedback({ type: 'success', message: 'Reply deleted.' });
      } catch (err) {
        setFeedback({ type: 'error', message: 'Failed to delete reply.' });
        handleFirestoreError(err, OperationType.DELETE, `courseReviewReplies/${id}`);
      } finally {
        setIsDeletingItem(false);
      }
    }
  };

  const handleDeleteCourse = async (id: string) => {
    setDeleteConfirm({ id, type: 'course' });
  };

  const handleDeleteReview = async (id: string) => {
    setOpenMenuReviewId(null);
    setDeleteConfirm({ id, type: 'review' });
  };

  const handleDeleteReply = async (id: string) => {
    setDeleteConfirm({ id, type: 'reply' });
  };

  const handleEditReviewInit = (review: CourseReview) => {
    setOpenMenuReviewId(null);
    setReviewForm({
      rating: review.rating,
      difficulty: review.difficulty,
      comment: review.comment,
      tips: review.tips,
      isAnonymous: review.isAnonymous
    });
    setEditingReviewId(review.id);
    setIsAddingReview(true);
  };

  const handleLikeReview = async (review: CourseReview) => {
    if (!user || likingReviewId === review.id) return;
    setLikingReviewId(review.id);
    try {
      const reviewRef = doc(db, 'courseReviews', review.id);
      const isLiked = review.likes && review.likes.includes(user.uid);
      await updateDoc(reviewRef, {
        likes: isLiked ? arrayRemove(user.uid) : arrayUnion(user.uid)
      });

      if (!isLiked && review.userId !== user.uid) {
        await addDoc(collection(db, 'notifications'), {
          userId: review.userId,
          type: 'like',
          message: `${profile?.displayName || 'Someone'} liked your review on ${review.courseCode}.`,
          read: false,
          relatedId: review.id,
          createdAt: new Date().toISOString()
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `courseReviews/${review.id}`);
    } finally {
      setLikingReviewId(null);
    }
  };

  const handleAddReply = async (reviewId: string, reviewUserId: string, courseCode: string) => {
    if (!user) return;
    const content = replyForms[reviewId]?.trim();
    if (!content) return;
    setReplyingReviewId(reviewId);
    try {
      await addDoc(collection(db, 'courseReviewReplies'), {
        reviewId,
        userId: user.uid,
        userName: profile?.displayName || 'GradePro User',
        content,
        createdAt: new Date().toISOString()
      });
      setReplyForms({ ...replyForms, [reviewId]: '' });
      setShowReplyInput({ ...showReplyInput, [reviewId]: false });

      if (user.uid !== reviewUserId) {
        await addDoc(collection(db, 'notifications'), {
          userId: reviewUserId,
          type: 'reply',
          message: `${profile?.displayName || 'Someone'} replied to your review on ${courseCode}.`,
          read: false,
          relatedId: reviewId,
          createdAt: new Date().toISOString()
        });
      }
    } catch (err) {
      setFeedback({ type: 'error', message: 'Failed to post reply. Please try again.' });
      handleFirestoreError(err, OperationType.CREATE, 'courseReviewReplies');
    } finally {
      setReplyingReviewId(null);
    }
  };

  const allCourses = [
    ...(metadata?.courseTemplates || []),
    ...communityCourses.map(c => ({ code: c.code, title: c.title, units: c.units, id: c.id, addedBy: c.addedBy }))
  ];

  const uniqueCoursesMap = new Map();
  allCourses.forEach(c => {
    if (!uniqueCoursesMap.has(c.code) || (c as any).id) {
      uniqueCoursesMap.set(c.code, c);
    }
  });
  const uniqueCourses = Array.from(uniqueCoursesMap.values());

  const filteredCourses = uniqueCourses.filter(t =>
    t.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
    t.title.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (initialLoading) {
    return <CourseLibrarySkeleton />;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6 sm:space-y-8"
    >
      <div className="bg-gradient-to-br from-indigo-600 to-indigo-800 p-6 sm:p-8 md:p-12 rounded-3xl sm:rounded-[2.5rem] text-white shadow-lg relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5 sm:gap-6">
          <div className="max-w-xl">
            <h1 className="text-2xl sm:text-4xl font-bold mb-2 sm:mb-4 tracking-tight">GradePro Library</h1>
            <p className="text-indigo-100 text-sm sm:text-lg leading-relaxed">
              The ultimate collaborative hub. Explore courses, read community reviews, and find study materials contributed by your peers.
            </p>
          </div>
          <button
            onClick={() => setIsAddingCourse(true)}
            className="w-full md:w-auto justify-center flex items-center px-6 py-3 bg-white text-indigo-600 font-bold rounded-2xl hover:bg-indigo-50 transition-all shadow-md active:scale-95 whitespace-nowrap shrink-0"
          >
            <PlusCircle className="h-5 w-5 mr-2" />
            Contribute Course
          </button>
        </div>
        <Users className="hidden sm:block absolute -bottom-10 -right-10 h-64 w-64 text-white/10" />
      </div>

      <InlineFeedback feedback={feedback} onDismiss={() => setFeedback(null)} />

      <div className="flex flex-col lg:flex-row gap-6 sm:gap-8">
        {/* Search & Course List */}
        <div className="lg:w-1/3 space-y-4 sm:space-y-6">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
            <input
              type="text"
              placeholder="Search code or title..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-12 pr-4 py-3.5 sm:py-4 bg-white border border-slate-200 text-slate-900 placeholder:text-slate-400 rounded-2xl sm:rounded-3xl focus:ring-2 focus:ring-indigo-500 outline-none shadow-sm font-medium text-sm sm:text-base"
            />
          </div>

          <div className="bg-white p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 shadow-sm flex flex-col max-h-[45vh] lg:max-h-[70vh]">
            <h3 className="font-bold text-slate-900 flex items-center mb-3 sm:mb-4 uppercase tracking-tighter text-xs sm:text-sm">
              <BookOpen className="h-4 w-4 mr-2 text-indigo-600 font-bold" />
              Catalogue
            </h3>
            <div className="space-y-2 overflow-y-auto pr-1 custom-scrollbar flex-1">
              {filteredCourses.length === 0 ? (
                <div className="text-center py-8">
                  <p className="text-slate-400 text-sm italic">No courses found matching your search.</p>
                </div>
              ) : filteredCourses.map((t, index) => (
                <button
                  key={`${t.code}-${(t as any).id || index}`}
                  onClick={() => {
                    setSelectedCourse(t.code);
                    setAiTips(null);
                  }}
                  className={`w-full text-left p-3.5 sm:p-4 rounded-2xl transition-all border ${
                    selectedCourse === t.code
                      ? 'bg-indigo-600 border-indigo-600 text-white shadow-md'
                      : 'bg-slate-50 border-transparent hover:border-slate-200 text-slate-700'
                  }`}
                >
                  <div className="flex justify-between items-start gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-base sm:text-lg leading-tight uppercase tracking-tight truncate">{t.code}</p>
                      <p className={`text-xs mt-1 line-clamp-2 ${selectedCourse === t.code ? 'text-indigo-100' : 'text-slate-500'}`}>
                        {t.title}
                      </p>
                    </div>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ${selectedCourse === t.code ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-600'}`}>
                      {t.units} Units
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Course Details & Activity */}
        <div className="lg:w-2/3 space-y-6 sm:space-y-8 min-w-0">
          {selectedCourse ? (
            <AnimatePresence mode="wait">
              <motion.div
                key={selectedCourse}
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                className="space-y-6 sm:space-y-8 pb-8"
              >
                {/* Course Header */}
                <div className="bg-white p-5 sm:p-8 rounded-3xl sm:rounded-[2.5rem] border border-slate-200 shadow-sm overflow-hidden relative">
                  <div className="hidden sm:block absolute top-0 right-0 p-8">
                    <BookOpen className="h-24 w-24 text-slate-100" />
                  </div>
                  <div className="relative z-10">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                      <div className="min-w-0">
                        <h2 className="text-2xl sm:text-4xl font-bold text-slate-900 uppercase tracking-tight">{selectedCourse}</h2>
                        <p className="text-slate-500 font-medium text-base sm:text-lg mt-1 break-words">
                          {uniqueCourses.find(c => c.code === selectedCourse)?.title}
                        </p>

                        {uniqueCourses.find(c => c.code === selectedCourse)?.addedBy === user?.uid && (
                          <div className="flex items-center space-x-4 mt-4">
                            <button
                              onClick={() => {
                                const course = communityCourses.find(c => c.code === selectedCourse);
                                if (course) {
                                  setCourseForm({ code: course.code, title: course.title, units: course.units });
                                  setEditingCourseId(course.id);
                                  setIsAddingCourse(true);
                                }
                              }}
                              className="flex items-center text-[11px] font-bold text-slate-500 hover:text-indigo-600 uppercase tracking-wider transition-colors"
                            >
                              <Edit2 className="h-3.5 w-3.5 mr-1" />
                              Edit Listing
                            </button>
                            <button
                              onClick={() => {
                                const course = communityCourses.find(c => c.code === selectedCourse);
                                if (course) handleDeleteCourse(course.id);
                              }}
                              className="flex items-center text-[11px] font-bold text-slate-500 hover:text-rose-600 uppercase tracking-wider transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5 mr-1" />
                              Remove
                            </button>
                          </div>
                        )}
                      </div>
                      <div className="flex items-center">
                        <button
                          onClick={() => generateAITips(selectedCourse)}
                          disabled={isGeneratingTips}
                          className="w-full sm:w-auto flex items-center justify-center px-5 sm:px-6 py-2.5 bg-indigo-600 text-white font-bold rounded-2xl hover:bg-indigo-700 transition-all shadow-md active:scale-95 disabled:opacity-50 sm:min-w-[165px] whitespace-nowrap shrink-0 text-sm sm:text-base"
                        >
                          {isGeneratingTips ? <Loader2 className="h-5 w-5 mr-2 animate-spin" /> : <Sparkles className="h-5 w-5 mr-2" />}
                          {isGeneratingTips ? 'Generating...' : 'AI Study Plan'}
                        </button>
                      </div>
                    </div>

                    {aiTips && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} className="prose prose-sm max-w-none prose-indigo bg-indigo-50/50 p-4 sm:p-6 rounded-2xl border border-indigo-100 mb-6">
                        <ReactMarkdown>{aiTips}</ReactMarkdown>
                      </motion.div>
                    )}

                    <div className="bg-slate-50 p-3.5 sm:p-4 rounded-2xl sm:rounded-3xl border border-slate-100 flex items-center justify-around text-center tabular-nums">
                      <div>
                        <p className="text-[10px] uppercase font-bold text-slate-400 tracking-widest mb-1">Reviews</p>
                        <p className="text-lg sm:text-xl font-bold text-slate-900">{reviews.filter(r => r.courseCode === selectedCourse).length}</p>
                      </div>
                      <div className="h-8 w-px bg-slate-200" />
                      <div>
                        <p className="text-[10px] uppercase font-bold text-slate-400 tracking-widest mb-1">Materials</p>
                        <p className="text-lg sm:text-xl font-bold text-slate-900">{materials.filter(m => m.courseCode === selectedCourse).length}</p>
                      </div>
                      <div className="h-8 w-px bg-slate-200" />
                      <div>
                        <p className="text-[10px] uppercase font-bold text-slate-400 tracking-widest mb-1">Avg Rating</p>
                        <p className="text-lg sm:text-xl font-bold text-emerald-600">
                          {reviews.filter(r => r.courseCode === selectedCourse).length > 0
                            ? (reviews.filter(r => r.courseCode === selectedCourse).reduce((acc, r) => acc + r.rating, 0) / reviews.filter(r => r.courseCode === selectedCourse).length).toFixed(1)
                            : '-'
                          }
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Reviews & Materials Sections */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8 text-left">
                  {/* Reviews Section */}
                  <div className="space-y-4 sm:space-y-6">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center">
                        <MessageSquare className="h-5 w-5 mr-2 text-indigo-600 shrink-0" />
                        Community Reviews
                      </h3>
                      <button
                        onClick={() => setIsAddingReview(true)}
                        className="px-3 py-1.5 bg-indigo-50 text-indigo-600 text-xs font-bold rounded-lg hover:bg-indigo-100 transition-colors shrink-0"
                      >
                        Add Review
                      </button>
                    </div>

                    <div className="space-y-4">
                      {reviews.filter(r => r.courseCode === selectedCourse).length === 0 ? (
                        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 text-center">
                          <p className="text-slate-400 italic text-sm">No reviews yet. Share your experience!</p>
                        </div>
                      ) : (
                        <AnimatePresence mode="popLayout">
                          {reviews.filter(r => r.courseCode === selectedCourse).map((r) => {
                            const isMine = r.userId === user?.uid;
                            const hasLiked = user && r.likes && r.likes.includes(user.uid);
                            const courseReplies = replies.filter(reply => reply.reviewId === r.id);
                            const isDeleting = deletingReviewId === r.id;
                            const isMenuOpen = openMenuReviewId === r.id;

                            return (
                              <motion.div
                                layout
                                key={r.id}
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: isDeleting ? 0.3 : 1, y: 0, scale: isDeleting ? 0.95 : 1 }}
                                exit={{ opacity: 0, scale: 0.8, transition: { duration: 0.2 } }}
                                className="bg-white p-4 sm:p-6 rounded-2xl sm:rounded-3xl border border-slate-200 shadow-sm space-y-3 relative"
                              >
                                <div className="flex justify-between items-center gap-2">
                                  <div className="flex items-center space-x-1">
                                    {[1, 2, 3, 4, 5].map((star) => (
                                      <Star key={star} className={`h-3.5 w-3.5 ${star <= r.rating ? 'text-amber-400 fill-amber-400' : 'text-slate-200'}`} />
                                    ))}
                                  </div>
                                  <div className="flex space-x-2 items-center">
                                    <span className="text-[10px] text-slate-400 font-bold uppercase truncate max-w-[120px]">{r.userName}</span>
                                    {isMine && (
                                      <div className="relative ml-1">
                                        <button
                                          type="button"
                                          onClick={() => setOpenMenuReviewId(isMenuOpen ? null : r.id)}
                                          className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-700 transition-colors"
                                          aria-label="Review options"
                                        >
                                          <MoreVertical className="w-4 h-4" />
                                        </button>
                                        {isMenuOpen && (
                                          <div className="absolute right-0 top-full mt-1 w-32 bg-white border border-slate-200 shadow-xl rounded-xl z-20 overflow-hidden flex flex-col">
                                            <button
                                              type="button"
                                              onClick={() => handleEditReviewInit(r)}
                                              disabled={isDeleting}
                                              className="px-3 py-2.5 text-left text-xs font-bold text-slate-700 hover:bg-slate-50 hover:text-indigo-600 w-full disabled:opacity-50 flex items-center space-x-2 transition-colors"
                                            >
                                              <Edit2 className="w-3.5 h-3.5" /> <span>Edit</span>
                                            </button>
                                            <div className="h-px bg-slate-100 w-full" />
                                            <button
                                              type="button"
                                              onClick={() => handleDeleteReview(r.id)}
                                              disabled={isDeleting}
                                              className="px-3 py-2.5 text-left text-xs font-bold text-rose-600 hover:bg-rose-50 w-full disabled:opacity-50 flex items-center space-x-2 transition-colors"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" /> <span>Delete</span>
                                            </button>
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>
                                <p className="text-slate-700 text-sm font-medium italic break-words">"{r.comment}"</p>
                                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                                  <p className="text-[10px] text-indigo-600 font-bold uppercase">Difficulty: {r.difficulty}/5</p>
                                  <div className="flex items-center space-x-4 text-[10px] uppercase text-slate-400">
                                    <button
                                      type="button"
                                      className="flex items-center space-x-1.5 hover:text-slate-600 transition-colors"
                                      onClick={() => setShowReplyInput({ ...showReplyInput, [r.id]: !showReplyInput[r.id] })}
                                    >
                                      <MessageSquare className="w-4 h-4" />
                                      <span className="font-bold text-sm tracking-widest tabular-nums">{courseReplies.length}</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={likingReviewId === r.id}
                                      className={`flex items-center space-x-1.5 transition-colors disabled:opacity-60 ${hasLiked ? 'text-rose-500' : 'hover:text-rose-500'}`}
                                      onClick={() => handleLikeReview(r)}
                                    >
                                      {likingReviewId === r.id ? (
                                        <Loader2 className="w-4 h-4 animate-spin text-rose-500" />
                                      ) : (
                                        <Heart className={`w-4 h-4 ${hasLiked ? 'fill-rose-500' : ''}`} />
                                      )}
                                      <span className="font-bold text-sm tracking-widest tabular-nums">{r.likes?.length || 0}</span>
                                    </button>
                                    <span className="font-medium">{new Date(r.createdAt).toLocaleDateString()}</span>
                                  </div>
                                </div>

                                {/* Replies Section */}
                                <AnimatePresence>
                                  {courseReplies.length > 0 && (
                                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="pt-2 pl-3 space-y-2 border-l-2 border-slate-100 mt-4 text-xs">
                                      {courseReplies.map(reply => (
                                        <div key={reply.id} className="bg-slate-50 p-3 rounded-xl text-slate-600 group/reply relative">
                                          <div className="flex justify-between items-center mb-1">
                                            <span className="font-bold text-[10px] text-slate-500 uppercase">{reply.userName}</span>
                                            {(reply.userId === user?.uid || profile?.role === 'admin') && (
                                              <button
                                                type="button"
                                                onClick={() => handleDeleteReply(reply.id)}
                                                className="p-1 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg opacity-100 md:opacity-0 md:group-hover/reply:opacity-100 focus:opacity-100 transition-all absolute right-2 top-2"
                                                title="Delete reply"
                                              >
                                                <Trash2 className="w-3.5 h-3.5" />
                                              </button>
                                            )}
                                          </div>
                                          <p className="pr-6 break-words">{reply.content}</p>
                                        </div>
                                      ))}
                                    </motion.div>
                                  )}
                                </AnimatePresence>

                                {/* Reply Input */}
                                <AnimatePresence>
                                  {showReplyInput[r.id] && (
                                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="pt-2 mt-2 flex">
                                      <input
                                        type="text"
                                        className="flex-1 min-w-0 px-3 py-2 text-xs bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 rounded-l-xl focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                        placeholder="Write a reply..."
                                        value={replyForms[r.id] || ''}
                                        onChange={(e) => setReplyForms({ ...replyForms, [r.id]: e.target.value })}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') handleAddReply(r.id, r.userId, r.courseCode);
                                        }}
                                      />
                                      <button
                                        type="button"
                                        disabled={replyingReviewId === r.id || !replyForms[r.id]?.trim()}
                                        className="px-3 bg-indigo-600 text-white rounded-r-xl text-[10px] font-bold uppercase hover:bg-indigo-700 transition disabled:opacity-50 flex items-center justify-center min-w-[60px]"
                                        onClick={() => handleAddReply(r.id, r.userId, r.courseCode)}
                                      >
                                        {replyingReviewId === r.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Reply'}
                                      </button>
                                    </motion.div>
                                  )}
                                </AnimatePresence>
                              </motion.div>
                            );
                          })}
                        </AnimatePresence>
                      )}
                    </div>
                  </div>

                  {/* Materials Section */}
                  <div className="space-y-4 sm:space-y-6">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center">
                        <FileText className="h-5 w-5 mr-2 text-rose-500 shrink-0" />
                        Study Materials
                      </h3>
                      <button
                        onClick={() => setIsAddingMaterial(true)}
                        className="px-3 py-1.5 bg-rose-50 text-rose-600 text-xs font-bold rounded-lg hover:bg-rose-100 transition-colors shrink-0"
                      >
                        Contribute
                      </button>
                    </div>

                    <div className="space-y-3">
                      {materials.filter(m => m.courseCode === selectedCourse).length === 0 ? (
                        <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 text-center">
                          <p className="text-slate-400 italic text-sm">Help others! Upload a past question or link to your notes.</p>
                        </div>
                      ) : (
                        materials.filter(m => m.courseCode === selectedCourse).map((m) => (
                          <a
                            href={m.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            key={m.id}
                            className="flex items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 hover:border-rose-300 hover:shadow-md transition-all group"
                          >
                            <div className="flex items-center space-x-3 overflow-hidden min-w-0">
                              <div className="p-2 bg-rose-50 rounded-lg group-hover:bg-rose-100 transition-colors shrink-0">
                                <FileText className="h-4 w-4 text-rose-600" />
                              </div>
                              <div className="overflow-hidden min-w-0">
                                <p className="font-bold text-slate-900 truncate text-sm">{m.title}</p>
                                <p className="text-[10px] text-slate-500 uppercase font-bold tracking-widest">{m.type}</p>
                              </div>
                            </div>
                            <ExternalLink className="h-4 w-4 text-slate-300 group-hover:text-rose-500 shrink-0" />
                          </a>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          ) : (
            <div className="h-full min-h-[340px] sm:min-h-[480px] flex flex-col items-center justify-center bg-white rounded-3xl sm:rounded-[3rem] border border-slate-200 border-dashed p-8 sm:p-12 text-center group">
              <div className="relative mb-6 sm:mb-8">
                <BookOpen className="h-16 w-16 sm:h-24 sm:w-24 text-slate-200 group-hover:text-indigo-200 transition-colors group-hover:scale-110 duration-500" />
                <PlusCircle className="absolute -bottom-2 -right-2 h-8 w-8 sm:h-10 sm:w-10 text-slate-200 transition-colors group-hover:text-indigo-300" />
              </div>
              <h3 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mb-3 sm:mb-4">Select a Knowledge Base</h3>
              <p className="text-slate-500 mt-1 max-w-sm text-sm sm:text-base font-medium leading-relaxed">
                Dive into specific courses to find student reviews, AI-generated success guides, and peer-contributed study materials.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* MODALS */}
      <AnimatePresence>
        {isAddingCourse && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="bg-white border border-slate-200 rounded-3xl sm:rounded-[2.5rem] shadow-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto"
            >
              <div className="p-5 sm:p-8 space-y-5 sm:space-y-6">
                <div className="flex justify-between items-center">
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">{editingCourseId ? 'Edit Course' : 'Contribute Course'}</h2>
                  <button onClick={() => { setIsAddingCourse(false); setEditingCourseId(null); }} className="p-1 text-slate-400 hover:text-slate-600">
                    <X className="h-6 w-6" />
                  </button>
                </div>
                <p className="text-slate-500 text-sm">
                  {editingCourseId ? "Update this course's information for the community." : 'Add a standard course to the library that others can benefit from.'}
                </p>
                <div className="space-y-4">
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block mb-2">Course Code</label>
                    <input
                      type="text"
                      placeholder="e.g. CSC 201"
                      className="w-full px-4 py-3 sm:px-5 sm:py-4 bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none font-bold uppercase tracking-widest text-sm sm:text-base"
                      value={courseForm.code}
                      onChange={e => setCourseForm({ ...courseForm, code: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block mb-2">Full Title</label>
                    <input
                      type="text"
                      placeholder="e.g. Algorithms & Data Structures"
                      className="w-full px-4 py-3 sm:px-5 sm:py-4 bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none font-bold text-sm sm:text-base"
                      value={courseForm.title}
                      onChange={e => setCourseForm({ ...courseForm, title: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block mb-2">Credit Units</label>
                    <input
                      type="number"
                      className="w-full px-4 py-3 sm:px-5 sm:py-4 bg-slate-50 border border-slate-200 text-slate-900 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none font-bold text-sm sm:text-base"
                      value={courseForm.units}
                      onChange={e => setCourseForm({ ...courseForm, units: parseInt(e.target.value, 10) || 0 })}
                    />
                  </div>
                </div>
                <button
                  onClick={handleAddCourse}
                  disabled={!courseForm.code || !courseForm.title || isSubmittingCourse}
                  className="w-full py-4 sm:py-5 bg-indigo-600 text-white font-bold rounded-2xl sm:rounded-3xl hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100 active:scale-95 disabled:opacity-50 mt-2 flex items-center justify-center"
                >
                  {isSubmittingCourse ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    editingCourseId ? 'Update Listing' : 'Publish to Library'
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {isAddingReview && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="bg-white border border-slate-200 rounded-3xl sm:rounded-[2.5rem] shadow-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto"
            >
              <div className="p-5 sm:p-8 space-y-5 sm:space-y-6">
                <div className="flex justify-between items-center">
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                    {editingReviewId ? 'Edit Review' : 'Student Review'}
                  </h2>
                  <button
                    onClick={() => {
                      setIsAddingReview(false);
                      setEditingReviewId(null);
                      setReviewForm({ rating: 5, difficulty: 3, comment: '', tips: '', isAnonymous: false });
                    }}
                    className="p-1 text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-6 w-6" />
                  </button>
                </div>
                <div className="space-y-4">
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block mb-1">Rating</label>
                    <div className="flex space-x-2">
                      {[1, 2, 3, 4, 5].map(s => (
                        <button type="button" key={s} onClick={() => setReviewForm({ ...reviewForm, rating: s })}>
                          <Star className={`h-8 w-8 ${s <= reviewForm.rating ? 'text-amber-400 fill-amber-400' : 'text-slate-200'}`} />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block mb-1">Difficulty level (1-5)</label>
                    <input type="range" min="1" max="5" value={reviewForm.difficulty} onChange={e => setReviewForm({ ...reviewForm, difficulty: parseInt(e.target.value) })} className="w-full accent-indigo-600" />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block mb-2">Experience</label>
                    <textarea
                      className="w-full px-4 py-3 sm:px-5 sm:py-4 bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none font-medium h-24 resize-none text-sm"
                      placeholder="What was the course like? (Lecturers, exams, etc.)"
                      value={reviewForm.comment}
                      onChange={e => setReviewForm({ ...reviewForm, comment: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block mb-2">Pro Prep Tip</label>
                    <input
                      className="w-full px-4 py-3 sm:px-5 sm:py-4 bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none text-xs italic"
                      placeholder="e.g. Focus on Chapter 4 for midterms"
                      value={reviewForm.tips}
                      onChange={e => setReviewForm({ ...reviewForm, tips: e.target.value })}
                    />
                  </div>
                  <label className="flex items-center space-x-2 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={reviewForm.isAnonymous}
                      onChange={e => setReviewForm({ ...reviewForm, isAnonymous: e.target.checked })}
                      className="h-4 w-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300 bg-white"
                    />
                    <span className="font-bold text-slate-600 uppercase tracking-wider text-[10px]">Post Anonymously</span>
                  </label>
                </div>
                <button
                  onClick={handleAddReview}
                  disabled={!reviewForm.comment || isSubmittingReview}
                  className="w-full py-4 sm:py-5 bg-indigo-600 text-white font-bold rounded-2xl sm:rounded-3xl hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100 active:scale-95 disabled:opacity-50 flex items-center justify-center"
                >
                  {isSubmittingReview ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    editingReviewId ? 'Save Changes' : 'Post Experience'
                  )}
                </button>

                {editingReviewId && (
                  <button
                    onClick={() => handleDeleteReview(editingReviewId)}
                    className="w-full py-4 border-2 border-rose-100 text-rose-600 font-bold rounded-2xl sm:rounded-3xl hover:bg-rose-50 hover:border-rose-200 transition-all active:scale-95 mt-2"
                  >
                    Delete Review
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        )}

        {isAddingMaterial && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="bg-white border border-slate-200 rounded-3xl sm:rounded-[2.5rem] shadow-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto"
            >
              <div className="p-5 sm:p-8 space-y-5 sm:space-y-6">
                <div className="flex justify-between items-center">
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Share Resource</h2>
                  <button onClick={() => setIsAddingMaterial(false)} className="p-1 text-slate-400 hover:text-slate-600">
                    <X className="h-6 w-6" />
                  </button>
                </div>
                <div className="space-y-4">
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block mb-2">Resource Title</label>
                    <input
                      className="w-full px-4 py-3 sm:px-5 sm:py-4 bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none font-bold text-sm"
                      placeholder="e.g. CSC 201 Past Questions 2023"
                      value={materialForm.title}
                      onChange={e => setMaterialForm({ ...materialForm, title: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block mb-2">Category</label>
                    <select
                      className="w-full px-4 py-3 sm:px-5 sm:py-4 bg-slate-50 border border-slate-200 text-slate-900 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none font-bold text-sm"
                      value={materialForm.type}
                      onChange={e => setMaterialForm({ ...materialForm, type: e.target.value as any })}
                    >
                      <option value="Note">Note / Summary</option>
                      <option value="Past Question">Past Question</option>
                      <option value="Textbook">Textbook</option>
                      <option value="Video">Video Link</option>
                      <option value="Link">External Resource</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block mb-2">URL or Upload File</label>
                    <input
                      className="w-full px-4 py-3 sm:px-5 sm:py-4 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none text-indigo-600 placeholder:text-slate-400 font-bold mb-2 text-sm"
                      placeholder="https://drive.google.com/..."
                      value={materialForm.url}
                      onChange={e => setMaterialForm({ ...materialForm, url: e.target.value })}
                      disabled={!!selectedFile}
                    />
                    <div className="flex items-center space-x-2">
                      <span className="text-xs text-slate-400 flex-shrink-0">OR</span>
                      <div className="relative w-full min-w-0">
                        <input
                          type="file"
                          accept=".pdf,.doc,.docx"
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                          onChange={(e) => {
                            if (e.target.files && e.target.files[0]) {
                              setSelectedFile(e.target.files[0]);
                              setMaterialForm({ ...materialForm, url: '' });
                            }
                          }}
                          disabled={!!materialForm.url}
                        />
                        <div className={`w-full px-4 py-3 sm:px-5 sm:py-4 bg-slate-50 border border-slate-200 text-slate-700 rounded-2xl text-xs font-bold truncate ${materialForm.url ? 'opacity-50' : ''}`}>
                          {selectedFile ? selectedFile.name : 'Click to Browse (PDF, DOC)'}
                        </div>
                      </div>
                      {selectedFile && (
                        <button onClick={() => setSelectedFile(null)} className="p-2 text-rose-500 hover:bg-rose-50 rounded-full shrink-0">
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {uploadProgress > 0 && selectedFile && (
                      <div className="mt-4 h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full bg-indigo-600 transition-all duration-300" style={{ width: `${uploadProgress}%` }} />
                      </div>
                    )}
                  </div>
                </div>
                <button
                  onClick={handleAddMaterial}
                  disabled={!materialForm.title || (!materialForm.url && !selectedFile) || isUploading}
                  className="w-full py-4 sm:py-5 bg-rose-600 text-white font-bold rounded-2xl sm:rounded-3xl hover:bg-rose-700 transition-all shadow-lg shadow-rose-100 active:scale-95 disabled:opacity-50 mt-2 flex items-center justify-center"
                >
                  {isUploading ? (
                    <span className="flex items-center gap-2">
                      <Loader2 className="h-5 w-5 animate-spin" />
                      <span>{selectedFile ? `Uploading... ${Math.round(uploadProgress)}%` : 'Saving...'}</span>
                    </span>
                  ) : 'Share Repository'}
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {deleteConfirm && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="bg-white border border-slate-200 rounded-3xl sm:rounded-[2.5rem] shadow-2xl w-full max-w-sm overflow-hidden p-6 sm:p-8 text-center space-y-5 sm:space-y-6">
              <div className="mx-auto w-14 h-14 sm:w-16 sm:h-16 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center">
                <Trash2 className="w-7 h-7 sm:w-8 sm:h-8" />
              </div>
              <h3 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Are you sure?</h3>
              <p className="text-slate-500 text-sm sm:text-base font-medium">This action cannot be undone. Are you sure you want to delete this {deleteConfirm.type}?</p>
              <div className="flex space-x-3 pt-2">
                <button
                  onClick={() => setDeleteConfirm(null)}
                  disabled={isDeletingItem}
                  className="flex-1 py-3.5 sm:py-4 bg-slate-100 text-slate-700 font-bold rounded-2xl hover:bg-slate-200 transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={performDelete}
                  disabled={isDeletingItem}
                  className="flex-1 py-3.5 sm:py-4 bg-rose-600 text-white font-bold rounded-2xl hover:bg-rose-700 transition-all shadow-lg shadow-rose-100 active:scale-95 disabled:opacity-50 flex items-center justify-center"
                >
                  {isDeletingItem ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Delete'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
