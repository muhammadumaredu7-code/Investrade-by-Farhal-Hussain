import { useEffect, useState } from 'react';
import { BookOpen, Edit, GraduationCap, Plus, Search, Save, Trash2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import AdminSidebar from '../../components/admin/adminSiderbar.jsx';
import dummyData from '../../assets/dummyData.json';
import { useAppContext } from '../../context/AppContext.jsx';
import { useAuth } from '../../context/authContext.js';
import { API_BASE_URL, apiFetch } from '../../config/api.js';
import { downloadAuthenticatedFile } from '../../utils/authenticatedDownloads.js';
import { useUsdPkrRate } from '../../hooks/useUsdPkrRate.js';
import { convertPkrToUsd, parseCurrencyAmount } from '../../utils/currency.js';
import { getUserDisplayName } from '../../utils/userDisplay.js';
import AdminReportButton from '../../components/admin/AdminReportButton.jsx';

const createCourseForm = (course = null, user = null) => ({
  title: course?.title || '',
  category: course?.category || '',
  level: course?.level || '',
  duration: course?.duration || '',
  badge: course?.badge || '',
  pricePKR: course?.pricePKR || '',
  instructorName: course?.instructor?.name || getUserDisplayName(user, ''),
  instructorRole: course?.instructor?.role || 'Course Instructor',
  instructorAvatar: course?.instructor?.avatar || user?.image || '',
  thumbnail: course?.thumbnail || '',
  shortDesc: course?.shortDesc || '',
  modules: course?.modules?.map((module) => ({ ...module })) || []
});

const createEnrollmentForm = (enrollment = null, courses = [], users = []) => {
  const course = courses.find((item) => item.id === enrollment?.courseId) || courses[0];

  return {
    userId: enrollment?.userId || users[0]?.id || '',
    courseId: enrollment?.courseId || course?.id || '',
    status: enrollment?.status || 'ACTIVE',
    progressPercentage: String(enrollment?.progressPercentage ?? 0),
    completedModules: String(enrollment?.completedModules ?? 0),
    totalModules: String(enrollment?.totalModules ?? course?.modules?.length ?? 0),
    lastWatchedModule: enrollment?.lastWatchedModule || ''
  };
};

const normalizeEnrollment = (enrollment) => ({
  ...enrollment,
  id: enrollment.id || enrollment._id,
  courseId: enrollment.courseId?.toString?.() || enrollment.courseId,
  title: enrollment.courseTitle || '',
  category: enrollment.courseCategory || '',
  level: enrollment.courseLevel || '',
  thumbnail: enrollment.courseThumbnail || '',
  instructor: enrollment.instructorName || '',
  progressPercentage: Number(enrollment.progressPercentage) || 0,
  completedModules: Number(enrollment.completedModules) || 0,
  totalModules: Number(enrollment.totalModules) || 0
});

const inputClass = 'w-full rounded-lg border border-white/[0.1] bg-black/30 px-3 py-2.5 text-sm text-white outline-none transition-colors focus:border-amber-300/50';
const labelClass = 'block space-y-1.5 text-xs font-medium text-gray-300';

const AdminCourses = () => {
  const { user } = useAuth();
  const {
    academyCourses,
    setAcademyCourses,
    academyCoursesLoading,
    academyCoursesError,
    refreshAcademyCourses
  } = useAppContext();
  const [activeTab, setActiveTab] = useState('catalog');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [enrollmentSearch, setEnrollmentSearch] = useState('');
  const [enrollmentStatusFilter, setEnrollmentStatusFilter] = useState('all');
  const [courseEnrollments, setCourseEnrollments] = useState([]);
  const [courseEnrollmentLoading, setCourseEnrollmentLoading] = useState(false);
  const [courseEnrollmentError, setCourseEnrollmentError] = useState('');
  const [enrollmentReloadKey, setEnrollmentReloadKey] = useState(0);
  const [clientOptions, setClientOptions] = useState([]);
  const [isSavingEnrollment, setIsSavingEnrollment] = useState(false);
  const [deletingEnrollmentId, setDeletingEnrollmentId] = useState(null);
  const [resendingReceiptId, setResendingReceiptId] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCourseId, setEditingCourseId] = useState(null);
  const [courseForm, setCourseForm] = useState(() => createCourseForm(null, user));
  const { exchangeRate, exchangeRateLoading, exchangeRateError, retryExchangeRate } = useUsdPkrRate();
  const [thumbnailFile, setThumbnailFile] = useState(null);
  const [isSavingCourse, setIsSavingCourse] = useState(false);
  const [deletingCourseId, setDeletingCourseId] = useState(null);
  const [isEnrollmentModalOpen, setIsEnrollmentModalOpen] = useState(false);
  const [editingEnrollmentId, setEditingEnrollmentId] = useState(null);
  const [enrollmentForm, setEnrollmentForm] = useState(() => createEnrollmentForm(null, academyCourses));
  const categories = [...new Set(academyCourses.map((course) => course.category).filter(Boolean))];

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (activeTab !== 'enrollments') return undefined;
    let active = true;
    const loadEnrollmentData = async () => {
      setCourseEnrollmentLoading(true);
      setCourseEnrollmentError('');
      try {
        const [enrollmentResponse, usersResponse] = await Promise.all([
          apiFetch(`${API_BASE_URL}/api/course-enrollments`, { credentials: 'include' }),
          apiFetch(`${API_BASE_URL}/api/users`, { credentials: 'include' })
        ]);
        const [enrollmentResult, usersResult] = await Promise.all([
          enrollmentResponse.json(),
          usersResponse.json()
        ]);
        if (!enrollmentResponse.ok || !enrollmentResult.success || !Array.isArray(enrollmentResult.enrollments)) {
          throw new Error(enrollmentResult.message || 'Academy enrollments could not be loaded.');
        }
        if (!usersResponse.ok || !usersResult.success || !Array.isArray(usersResult.users)) {
          throw new Error(usersResult.message || 'Client accounts could not be loaded.');
        }
        if (active) {
          setCourseEnrollments(enrollmentResult.enrollments.map(normalizeEnrollment));
          setClientOptions(usersResult.users
            .filter((user) => user.role !== 'admin' && user.status === 'active' && user.email)
            .map((user) => ({
              id: user.id || user._id,
              name: user.name || user.email || 'Client',
              email: user.email || '',
              image: user.image || ''
            })));
        }
      } catch (error) {
        if (active) setCourseEnrollmentError(error.message || 'Academy enrollment data could not be loaded.');
      } finally {
        if (active) setCourseEnrollmentLoading(false);
      }
    };
    void loadEnrollmentData();
    return () => {
      active = false;
    };
  }, [activeTab, enrollmentReloadKey]);

  const notify = (message, isError = false) => {
    const showToast = isError ? toast.error : toast.success;
    showToast(message, { duration: 3000, position: 'top-right' });
  };

  const openCourseModal = (course = null) => {
    setEditingCourseId(course?.id || null);
    setCourseForm(createCourseForm(course, user));
    setThumbnailFile(null);
    setIsModalOpen(true);
  };

  const closeCourseModal = () => {
    setIsModalOpen(false);
    setEditingCourseId(null);
    setCourseForm(createCourseForm(null, user));
    setThumbnailFile(null);
  };

  const updateModule = (index, key, value) => {
    setCourseForm((current) => ({
      ...current,
      modules: current.modules.map((module, moduleIndex) => (
        moduleIndex === index ? { ...module, [key]: value } : module
      ))
    }));
  };

  const handleThumbnailChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify('Please select a valid image file', true);
      event.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      notify('Thumbnail image must be 5 MB or smaller', true);
      event.target.value = '';
      return;
    }

    setThumbnailFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      setCourseForm((current) => ({ ...current, thumbnail: String(reader.result || '') }));
    };
    reader.onerror = () => {
      setThumbnailFile(null);
      notify('Unable to read the selected thumbnail', true);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveCourse = async (event) => {
    event.preventDefault();
    const existingCourse = academyCourses.find((course) => course.id === editingCourseId);
    const modules = courseForm.modules
      .filter((module) => module.title.trim() && module.videoUrl.trim())
      .map((module) => ({
        title: module.title.trim(),
        description: (module.description || '').trim(),
        videoUrl: module.videoUrl.trim(),
        type: module.type
      }));
    const priceAmountPKR = parseCurrencyAmount(courseForm.pricePKR);
    const priceUSD = convertPkrToUsd(courseForm.pricePKR, exchangeRate?.rate);

    if (!courseForm.title.trim() || !courseForm.category || priceAmountPKR === null || priceAmountPKR <= 0) {
      notify('Complete the course title, category, and enter a valid PKR price', true);
      return;
    }
    if (!exchangeRate || exchangeRateError || !priceUSD) {
      notify('The live USD/PKR rate is unavailable. Retry the rate before saving.', true);
      return;
    }
    if (!courseForm.shortDesc.trim()) {
      notify('Complete the course description', true);
      return;
    }
    if (modules.length === 0) {
      notify('Add at least one complete course module', true);
      return;
    }

    const payload = new FormData();
    payload.append('title', courseForm.title.trim());
    payload.append('category', courseForm.category.trim());
    payload.append('level', courseForm.level.trim());
    payload.append('duration', courseForm.duration.trim());
    payload.append('badge', courseForm.badge.trim());
    payload.append('pricePKR', courseForm.pricePKR.trim());
    payload.append('priceUSD', priceUSD);
    payload.append('shortDesc', courseForm.shortDesc.trim());
    payload.append('modules', JSON.stringify(modules));
    payload.append('instructor', JSON.stringify({
      name: courseForm.instructorName.trim(),
      role: courseForm.instructorRole.trim(),
      avatar: courseForm.instructorAvatar.trim()
    }));
    if (thumbnailFile) {
      payload.append('thumbnail', thumbnailFile);
    } else if (existingCourse && !courseForm.thumbnail.trim()) {
      payload.append('thumbnail', '');
    }

    setIsSavingCourse(true);
    try {
      const endpoint = existingCourse
        ? `${API_BASE_URL}/api/courses/${encodeURIComponent(existingCourse.id)}`
        : `${API_BASE_URL}/api/courses`;
      const response = await apiFetch(endpoint, {
        method: existingCourse ? 'PATCH' : 'POST',
        credentials: 'include',
        body: payload
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.course) {
        throw new Error(result.message || 'Course could not be saved.');
      }

      const savedCourse = {
        ...result.course,
        id: result.course.id || result.course._id,
        instructor: {
          name: result.course.instructor?.name || '',
          role: result.course.instructor?.role || '',
          avatar: result.course.instructor?.avatar || ''
        },
        modules: Array.isArray(result.course.modules) ? result.course.modules : [],
        comments: Array.isArray(result.course.comments) ? result.course.comments : []
      };
      setAcademyCourses((current) => existingCourse
        ? current.map((course) => course.id === savedCourse.id ? savedCourse : course)
        : [savedCourse, ...current.filter((course) => course.id !== savedCourse.id)]);
      void refreshAcademyCourses();
      closeCourseModal();
      notify(existingCourse ? 'Course updated successfully' : 'Course added to Academy');
    } catch (error) {
      console.error('Unable to save Academy course to the database.', error);
      notify(error.message || 'Course could not be saved. Please try again.', true);
    } finally {
      setIsSavingCourse(false);
    }
  };

  const handleDeleteCourse = async (course) => {
    if (!window.confirm(`Delete "${course.title}" from the Academy catalog?`)) return;
    setDeletingCourseId(course.id);
    try {
      const response = await apiFetch(`${API_BASE_URL}/api/courses/${encodeURIComponent(course.id)}`, {
        method: 'DELETE',
        credentials: 'include'
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Course could not be deleted.');
      }
      setAcademyCourses((current) => current.filter((item) => item.id !== course.id));
      void refreshAcademyCourses();
      notify('Course removed from Academy');
    } catch (error) {
      console.error('Unable to delete Academy course from the database.', error);
      notify(error.message || 'Course could not be deleted. Please try again.', true);
    } finally {
      setDeletingCourseId(null);
    }
  };

  const openEnrollmentModal = (enrollment = null) => {
    setEditingEnrollmentId(enrollment?.id || null);
    setEnrollmentForm(createEnrollmentForm(enrollment, academyCourses, clientOptions));
    setIsEnrollmentModalOpen(true);
  };

  const closeEnrollmentModal = () => {
    setIsEnrollmentModalOpen(false);
    setEditingEnrollmentId(null);
    setEnrollmentForm(createEnrollmentForm(null, academyCourses, clientOptions));
  };

  const handleSaveEnrollment = async (event) => {
    event.preventDefault();
    const course = academyCourses.find((item) => item.id === enrollmentForm.courseId);
    if (!course) {
      notify('Select a course from the Academy catalog', true);
      return;
    }

    const existingEnrollment = courseEnrollments.find((item) => item.id === editingEnrollmentId);
    const selectedClient = clientOptions.find((client) => client.id === enrollmentForm.userId);
    if (!existingEnrollment && !selectedClient) {
      notify('Select an active client account', true);
      return;
    }

    const totalModules = Math.max(0, Number(enrollmentForm.totalModules) || course.modules.length);
    const isCompleted = enrollmentForm.status === 'COMPLETED';
    const completedModules = isCompleted
      ? totalModules
      : Math.min(totalModules, Math.max(0, Number(enrollmentForm.completedModules) || 0));
    const progressPercentage = isCompleted
      ? 100
      : Math.min(100, Math.max(0, Number(enrollmentForm.progressPercentage) || 0));
    const payload = {
      status: enrollmentForm.status,
      progressPercentage,
      completedModules,
      totalModules,
      lastWatchedModule: enrollmentForm.lastWatchedModule.trim()
    };
    if (!existingEnrollment) {
      payload.userId = selectedClient.id;
      payload.courseId = course.id;
    }

    setIsSavingEnrollment(true);
    try {
      const response = await apiFetch(
        existingEnrollment
          ? `${API_BASE_URL}/api/course-enrollments/${encodeURIComponent(existingEnrollment.id)}`
          : `${API_BASE_URL}/api/course-enrollments`,
        {
          method: existingEnrollment ? 'PATCH' : 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }
      );
      const result = await response.json();
      if (!response.ok || !result.success || !result.enrollment) {
        throw new Error(result.message || 'Enrollment could not be saved.');
      }

      const savedEnrollment = normalizeEnrollment(result.enrollment);
      setCourseEnrollments((current) => existingEnrollment
        ? current.map((item) => item.id === savedEnrollment.id ? savedEnrollment : item)
        : [savedEnrollment, ...current]);
      setEnrollmentReloadKey((current) => current + 1);
      closeEnrollmentModal();
      notify(existingEnrollment ? 'Enrollment progress updated' : 'Course access granted');
    } catch (error) {
      notify(error.message || 'Enrollment could not be saved.', true);
    } finally {
      setIsSavingEnrollment(false);
    }
  };

  const handleDeleteEnrollment = async (enrollment) => {
    if (!window.confirm(`Remove ${enrollment.customerName}'s enrollment in "${enrollment.title}"?`)) return;
    setDeletingEnrollmentId(enrollment.id);
    try {
      const response = await apiFetch(`${API_BASE_URL}/api/course-enrollments/${encodeURIComponent(enrollment.id)}`, {
        method: 'DELETE',
        credentials: 'include'
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Course enrollment could not be removed.');
      }
      setCourseEnrollments((current) => current.filter((item) => item.id !== enrollment.id));
      notify('Course enrollment removed');
    } catch (error) {
      notify(error.message || 'Course enrollment could not be removed.', true);
    } finally {
      setDeletingEnrollmentId(null);
    }
  };

  const handleResendEnrollmentReceipt = async (enrollment) => {
    setResendingReceiptId(enrollment.id);
    try {
      const response = await apiFetch(`${API_BASE_URL}/api/course-enrollments/${encodeURIComponent(enrollment.id)}/receipt`, {
        method: 'POST',
        credentials: 'include'
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.enrollment) {
        throw new Error(result.message || 'Academy receipt emails could not be sent.');
      }
      const updatedEnrollment = normalizeEnrollment(result.enrollment);
      setCourseEnrollments((current) => current.map((item) => (
        item.id === updatedEnrollment.id ? updatedEnrollment : item
      )));
      const emailSummary = `Client receipt emailed: ${result.emailDelivery?.customer ? 'yes' : 'no'}; admin receipts sent: ${result.emailDelivery?.adminsSent || 0}.`;
      notify(`${emailSummary} ${result.warnings?.join(' ') || ''}`.trim(), Boolean(result.warnings?.length));
    } catch (error) {
      notify(error.message || 'Academy receipt emails could not be sent.', true);
    } finally {
      setResendingReceiptId(null);
    }
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredCourses = academyCourses.filter((course) => {
    const searchableText = [
      course.title,
      course.category,
      course.instructor?.name,
      course.instructor?.role,
      course.shortDesc
    ].filter(Boolean).join(' ').toLowerCase();
    return searchableText.includes(normalizedQuery)
      && (categoryFilter === 'all' || course.category === categoryFilter);
  });
  const normalizedEnrollmentQuery = enrollmentSearch.trim().toLowerCase();
  const filteredEnrollments = courseEnrollments.filter((enrollment) => {
    const searchText = [enrollment.customerName, enrollment.customerEmail, enrollment.title, enrollment.category, enrollment.instructor]
      .filter(Boolean).join(' ').toLowerCase();
    return searchText.includes(normalizedEnrollmentQuery)
      && (enrollmentStatusFilter === 'all' || enrollment.status === enrollmentStatusFilter);
  });

  return (
    <div className="relative flex min-h-screen overflow-x-hidden bg-[#050806] text-white selection:bg-amber-300 selection:text-black">
      <AdminSidebar />
      <main className="relative z-10 min-w-0 flex-1 space-y-6 px-4 pb-8 pt-20 sm:space-y-8 sm:px-8 sm:pb-10 sm:pt-8 lg:ml-72">
        <header className="flex flex-col gap-5 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="mb-2 inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-amber-200">
              <GraduationCap className="h-4 w-4" aria-hidden="true" />
              {dummyData.academyPage.badge}
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">{activeTab === 'catalog' ? 'Course Catalog' : 'Enrollments & Progress'}</h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-gray-400">{activeTab === 'catalog' ? 'Manage courses and review how many enrollment records each course has.' : 'Review each client enrollment and update its completion progress.'}</p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <AdminReportButton
              title={activeTab === 'catalog' ? 'Investrade Course Catalog' : 'Investrade Course Enrollments'}
              fileName={activeTab === 'catalog' ? 'investrade-course-catalog' : 'investrade-course-enrollments'}
              rows={activeTab === 'catalog' ? filteredCourses : filteredEnrollments}
              columns={activeTab === 'catalog'
                ? [
                    { key: 'title', label: 'Course' },
                    { key: 'category', label: 'Category' },
                    { key: 'level', label: 'Level' },
                    { key: 'duration', label: 'Duration' },
                    { key: 'pricePKR', label: 'PKR Price' },
                    { key: 'badge', label: 'Badge' }
                  ]
                : [
                    { key: 'customerName', label: 'Client' },
                    { key: 'customerEmail', label: 'Email' },
                    { key: 'title', label: 'Course' },
                    { key: 'status', label: 'Status' },
                    { key: 'progressPercentage', label: 'Progress', value: (row) => `${row.progressPercentage || 0}%` },
                    { key: 'completedModules', label: 'Completed Modules' },
                    { key: 'totalModules', label: 'Total Modules' }
                  ]}
            />
          {activeTab === 'catalog' ? (
            <button type="button" onClick={() => openCourseModal()} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-300 px-5 py-3 text-sm font-bold text-black transition-all hover:-translate-y-0.5 hover:bg-amber-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 sm:w-auto">
              <Plus className="h-4 w-4" aria-hidden="true" /> Add course
            </button>
          ) : (
            <button type="button" disabled={courseEnrollmentLoading || clientOptions.length === 0 || academyCourses.length === 0} onClick={() => openEnrollmentModal()} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-300 px-5 py-3 text-sm font-bold text-black transition-all hover:-translate-y-0.5 hover:bg-amber-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto">
              <Plus className="h-4 w-4" aria-hidden="true" /> Add enrollment
            </button>
          )}
          </div>
        </header>

        <nav aria-label="Course management views" className="grid w-full max-w-lg grid-cols-2 gap-1 rounded-xl border border-white/[0.08] bg-white/[0.025] p-1 sm:rounded-2xl">
          <button type="button" onClick={() => setActiveTab('catalog')} aria-pressed={activeTab === 'catalog'} className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 ${activeTab === 'catalog' ? 'bg-amber-300 text-black' : 'text-gray-400 hover:bg-white/[0.05] hover:text-white'}`}>
            <BookOpen className="h-4 w-4" aria-hidden="true" /> Catalog ({academyCourses.length})
          </button>
          <button type="button" onClick={() => setActiveTab('enrollments')} aria-pressed={activeTab === 'enrollments'} className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 ${activeTab === 'enrollments' ? 'bg-amber-300 text-black' : 'text-gray-400 hover:bg-white/[0.05] hover:text-white'}`}>
            <GraduationCap className="h-4 w-4" aria-hidden="true" /> Enrollments ({courseEnrollments.length})
          </button>
        </nav>

        {activeTab === 'catalog' && (
          <>
        <section aria-label="Course filters" className="grid gap-3 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-4">
          <label className="block min-w-0 space-y-1.5 text-[11px] font-semibold text-gray-400">
            Search courses
            <span className="relative block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" aria-hidden="true" />
              <input type="search" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Title, instructor, category" className="min-h-10 w-full rounded-lg border border-white/[0.1] bg-black/30 py-2 pl-9 pr-3 text-sm font-normal text-white outline-none placeholder:text-gray-600 focus:border-amber-300/40" />
            </span>
          </label>
          <label className="block space-y-1.5 text-[11px] font-semibold text-gray-400">
            Category
            <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="min-h-10 w-full rounded-lg border border-white/[0.1] bg-[#10140f] px-3 py-2 text-sm font-normal text-white outline-none focus:border-amber-300/40 sm:min-w-48">
              <option value="all">All categories</option>
              {categories.map((category) => <option key={category} value={category}>{category}</option>)}
            </select>
          </label>
        </section>

        <p className="px-1 text-xs text-gray-500">Showing {filteredCourses.length} of {academyCourses.length} courses</p>

        {academyCoursesError && (
          <section role="alert" className="flex flex-col gap-3 rounded-xl border border-rose-300/20 bg-rose-400/[0.05] p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-rose-200">{academyCoursesError}</p>
            <button type="button" onClick={() => void refreshAcademyCourses()} className="min-h-10 shrink-0 rounded-lg border border-rose-200/20 px-4 text-xs font-semibold text-rose-100 hover:bg-rose-300/10">Retry loading courses</button>
          </section>
        )}

        {academyCoursesLoading ? (
          <section role="status" className="rounded-2xl border border-white/[0.08] px-5 py-12 text-center text-sm text-gray-400">Loading Academy courses…</section>
        ) : filteredCourses.length > 0 ? (
          <section aria-label="Academy courses" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filteredCourses.map((course) => (
              <article key={course.id} className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#080a08]/90 transition-all duration-200 hover:-translate-y-1 hover:border-amber-300/25 hover:shadow-[0_16px_36px_rgba(0,0,0,0.28)]">
                <div className="relative aspect-[16/9] overflow-hidden bg-white/[0.03]">
                  {course.thumbnail && <img src={course.thumbnail} alt={course.title} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />}
                  <span className="absolute left-3 top-3 rounded-full border border-white/10 bg-black/75 px-2.5 py-1 text-[10px] font-semibold text-amber-100">{course.category}</span>
                  {course.badge && <span className="absolute right-3 top-3 rounded-full bg-amber-300 px-2.5 py-1 text-[9px] font-bold text-black">{course.badge}</span>}
                </div>
                <div className="flex flex-1 flex-col gap-4 p-4 sm:p-5">
                  <div>
                    <h2 className="line-clamp-2 text-base font-semibold leading-snug text-white">{course.title}</h2>
                    <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-gray-400">{course.shortDesc}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div><p className="text-[10px] uppercase text-gray-500">Instructor</p><p className="mt-1 truncate font-medium text-gray-200">{course.instructor?.name}</p></div>
                    <div><p className="text-[10px] uppercase text-gray-500">Duration / level</p><p className="mt-1 text-gray-200">{course.duration} · {course.level}</p></div>
                    <div><p className="text-[10px] uppercase text-gray-500">Price</p><p className="mt-1 font-semibold text-amber-200">{course.pricePKR} <span className="font-normal text-gray-400">({course.priceUSD})</span></p></div>
                    <div><p className="text-[10px] uppercase text-gray-500">Enrollments</p><p className="mt-1 text-gray-200">{courseEnrollments.filter((enrollment) => enrollment.title === course.title).length} enrolled · {course.modules.length} modules</p></div>
                  </div>
                  <div className="mt-auto flex items-center gap-2 border-t border-white/[0.07] pt-4">
                    <button type="button" onClick={() => openCourseModal(course)} className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-amber-300/20 bg-amber-300/[0.06] px-3 text-xs font-semibold text-amber-100 transition-colors hover:bg-amber-300/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200">
                      <Edit className="h-3.5 w-3.5" aria-hidden="true" /> Edit course
                    </button>
                    <button type="button" disabled={deletingCourseId === course.id} onClick={() => void handleDeleteCourse(course)} aria-label={`Delete ${course.title}`} title="Delete course" className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-rose-300/20 bg-rose-400/[0.05] text-rose-300 transition-colors hover:bg-rose-400/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 disabled:cursor-wait disabled:opacity-50">
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </section>
        ) : academyCoursesError ? null : (
          <section className="rounded-2xl border border-dashed border-white/[0.12] px-5 py-12 text-center">
            <BookOpen className="mx-auto h-8 w-8 text-amber-200" aria-hidden="true" />
            <h2 className="mt-3 text-base font-semibold text-white">No matching courses</h2>
            <p className="mt-1 text-sm text-gray-400">Adjust the search or category filter, or add a course.</p>
          </section>
        )}
          </>
        )}

        {activeTab === 'enrollments' && (
          <section aria-label="Client course enrollments" className="space-y-4">
            <div className="grid gap-3 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3 sm:grid-cols-[minmax(0,1fr)_180px] sm:p-4">
              <label className="block min-w-0 space-y-1.5 text-[11px] font-semibold text-gray-400">Search enrollments
                <span className="relative block"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" aria-hidden="true" /><input type="search" value={enrollmentSearch} onChange={(event) => setEnrollmentSearch(event.target.value)} placeholder="Client, email, or course" className="min-h-10 w-full rounded-lg border border-white/[0.1] bg-black/30 py-2 pl-9 pr-3 text-sm font-normal text-white outline-none placeholder:text-gray-600 focus:border-amber-300/40" /></span>
              </label>
              <label className="block space-y-1.5 text-[11px] font-semibold text-gray-400">Enrollment status
                <select value={enrollmentStatusFilter} onChange={(event) => setEnrollmentStatusFilter(event.target.value)} className="min-h-10 w-full rounded-lg border border-white/[0.1] bg-[#10140f] px-3 py-2 text-sm font-normal text-white outline-none focus:border-amber-300/40"><option value="all">All statuses</option><option value="PENDING">Pending</option><option value="ACTIVE">In progress</option><option value="COMPLETED">Completed</option><option value="REJECTED">Rejected</option></select>
              </label>
            </div>
            <p className="px-1 text-xs text-gray-500">Showing {filteredEnrollments.length} of {courseEnrollments.length} enrollment records</p>
            {courseEnrollmentError && (
              <section role="alert" className="flex flex-col gap-3 rounded-xl border border-rose-300/20 bg-rose-400/[0.05] p-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-rose-200">{courseEnrollmentError}</p>
                <button type="button" onClick={() => setEnrollmentReloadKey((current) => current + 1)} className="min-h-10 shrink-0 rounded-lg border border-rose-200/20 px-4 text-xs font-semibold text-rose-100 hover:bg-rose-300/10">Retry</button>
              </section>
            )}
            {courseEnrollmentLoading ? (
              <section role="status" className="rounded-2xl border border-white/[0.08] px-5 py-12 text-center text-sm text-gray-400">Loading enrollment records…</section>
            ) : courseEnrollmentError ? null : filteredEnrollments.length > 0 ? (
              <div className="grid gap-4 xl:grid-cols-2">
                {filteredEnrollments.map((enrollment) => {
                  const progress = Math.min(100, Math.max(0, Number(enrollment.progressPercentage) || 0));
                  const linkedCourse = academyCourses.find((course) => course.id === enrollment.courseId);
                  return (
                    <article key={enrollment.id} className="rounded-2xl border border-white/[0.08] bg-[#080a08]/90 p-4 transition-colors hover:border-sky-300/20 sm:p-5">
                      <header className="flex min-w-0 items-start justify-between gap-3 border-b border-white/[0.07] pb-4">
                        <div className="flex min-w-0 items-center gap-3">
                          {enrollment.customerImage
                            ? <img src={enrollment.customerImage} alt="" className="h-11 w-11 shrink-0 rounded-xl border border-white/10 object-cover" />
                            : <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] text-sm font-bold text-gray-300">{enrollment.customerName?.slice(0, 1).toUpperCase() || '?'}</span>}
                          <div className="min-w-0"><p className="truncate text-sm font-semibold text-white">{enrollment.customerName}</p><p className="truncate text-xs text-gray-400">{enrollment.customerEmail}</p></div>
                        </div>
                        <div className="flex shrink-0 gap-2">
                          <button type="button" onClick={() => openEnrollmentModal(enrollment)} aria-label={`Edit ${enrollment.title} enrollment`} title="Edit enrollment" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-amber-300/20 bg-amber-300/[0.06] text-amber-200 transition-colors hover:bg-amber-300/15"><Edit className="h-4 w-4" aria-hidden="true" /></button>
                          <button type="button" disabled={deletingEnrollmentId === enrollment.id} onClick={() => void handleDeleteEnrollment(enrollment)} aria-label={`Remove ${enrollment.title} enrollment`} title="Remove enrollment" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-rose-300/20 bg-rose-400/[0.05] text-rose-300 transition-colors hover:bg-rose-400/15 disabled:cursor-wait disabled:opacity-50"><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
                        </div>
                      </header>
                      <div className="mt-4 flex items-start gap-3">
                        {enrollment.thumbnail && <img src={enrollment.thumbnail} alt="" className="h-14 w-20 shrink-0 rounded-lg object-cover" />}
                        <div className="min-w-0"><p className="text-[10px] font-semibold uppercase text-sky-200">{enrollment.category} · {enrollment.level}</p><h2 className="mt-1 break-words text-sm font-semibold text-white">{enrollment.title}</h2><p className="mt-1 text-xs text-gray-400">Instructor: {enrollment.instructor}</p></div>
                      </div>
                      <div className="mt-4 rounded-lg border border-amber-300/15 bg-amber-300/[0.04] px-3 py-2.5">
                        <p className="text-[10px] font-semibold uppercase text-gray-500">Course fee</p>
                        <p className="mt-1 text-sm font-semibold text-amber-200">{enrollment.pricePKR || linkedCourse?.pricePKR || 'Price not available'}{(enrollment.priceUSD || linkedCourse?.priceUSD) ? <span className="ml-2 text-xs font-normal text-gray-400">({enrollment.priceUSD || linkedCourse?.priceUSD})</span> : null}</p>
                        <p className="mt-1 text-[10px] text-gray-400">Payment: {enrollment.paymentStatus === 'Waived' ? 'Admin grant — no payment' : 'No charge processed'}</p>
                        {enrollment.receiptAvailable && (
                          <button
                            type="button"
                            onClick={() => {
                              void downloadAuthenticatedFile(
                                `${API_BASE_URL}/api/course-enrollments/${encodeURIComponent(enrollment.id)}/receipt`,
                                `${enrollment.title || 'course'}-receipt.pdf`
                              ).catch((error) => toast.error(error.message || 'The receipt could not be downloaded.'));
                            }}
                            className="mt-2 inline-flex items-center gap-1 text-[10px] font-bold text-emerald-200 underline underline-offset-2"
                          >
                            Download receipt
                          </button>
                        )}
                        {enrollment.receiptAvailable && enrollment.isDemo && ['ACTIVE', 'COMPLETED'].includes(enrollment.status) && (
                          <button type="button" disabled={resendingReceiptId === enrollment.id} onClick={() => void handleResendEnrollmentReceipt(enrollment)} className="mt-2 block text-[10px] font-bold text-amber-200 underline underline-offset-2 disabled:opacity-50">
                            {resendingReceiptId === enrollment.id ? 'Sending…' : 'Resend receipt emails'}
                          </button>
                        )}
                      </div>
                      <div className="mt-4 flex items-center justify-between gap-3 text-xs"><span className="font-medium text-gray-300">Course progress</span><span className="font-semibold text-sky-200">{progress}% · {enrollment.status === 'COMPLETED' ? 'Completed' : enrollment.status === 'ACTIVE' ? 'In progress' : enrollment.status}</span></div>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/[0.07]" role="progressbar" aria-label={`${enrollment.title} progress`} aria-valuemin="0" aria-valuemax="100" aria-valuenow={progress}><div className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-300 transition-[width]" style={{ width: `${progress}%` }} /></div>
                      <div className="mt-2 flex flex-col gap-1 text-[11px] text-gray-400 sm:flex-row sm:items-center sm:justify-between"><span>{enrollment.completedModules} of {enrollment.totalModules} modules completed</span><span className="break-words">Last watched: {enrollment.lastWatchedModule || 'Not started'}</span></div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-white/[0.12] px-5 py-12 text-center"><GraduationCap className="mx-auto h-8 w-8 text-sky-200" aria-hidden="true" /><h2 className="mt-3 text-base font-semibold text-white">No matching enrollments</h2><p className="mt-1 text-sm text-gray-400">No enrollment records match this search or status filter.</p></div>
            )}
          </section>
        )}
      </main>

      {isEnrollmentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm">
          <section role="dialog" aria-modal="true" aria-labelledby="enrollment-modal-title" className="my-auto max-h-[calc(100dvh-2rem)] w-full max-w-2xl overflow-y-auto rounded-2xl border border-sky-300/20 bg-[#080a08] p-5 shadow-[0_20px_60px_rgba(0,0,0,0.6)] sm:rounded-3xl sm:p-7">
            <header className="mb-5 flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
              <div>
                <h2 id="enrollment-modal-title" className="text-lg font-bold text-white">{editingEnrollmentId ? 'Edit enrollment progress' : 'Add course enrollment'}</h2>
                <p className="mt-1 text-xs text-gray-400">{editingEnrollmentId ? 'Update persisted course access and learning progress.' : 'Grant a registered client course access. This does not record a payment.'}</p>
              </div>
              <button type="button" onClick={closeEnrollmentModal} aria-label="Close dialog" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-white/[0.06] hover:text-white"><X className="h-4 w-4" aria-hidden="true" /></button>
            </header>

            <form onSubmit={handleSaveEnrollment} className="space-y-4">
              {!editingEnrollmentId && (
                <label className={labelClass}>Client<select required value={enrollmentForm.userId} onChange={(event) => setEnrollmentForm((current) => ({ ...current, userId: event.target.value }))} className={inputClass}>
                  <option value="">Select a registered client</option>
                  {clientOptions.map((client) => <option key={client.id} value={client.id}>{client.name} · {client.email}</option>)}
                </select></label>
              )}

              <label className={labelClass}>Course<select required disabled={Boolean(editingEnrollmentId)} value={enrollmentForm.courseId} onChange={(event) => {
                const selectedCourse = academyCourses.find((course) => course.id === event.target.value);
                setEnrollmentForm((current) => ({
                  ...current,
                  courseId: event.target.value,
                  totalModules: String(selectedCourse?.modules.length || 0),
                  completedModules: String(Math.min(Number(current.completedModules) || 0, selectedCourse?.modules.length || 0))
                }));
              }} className={inputClass}><option value="">Select a course</option>{academyCourses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}</select></label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className={labelClass}>Enrollment status<select value={enrollmentForm.status} onChange={(event) => setEnrollmentForm((current) => ({ ...current, status: event.target.value }))} className={inputClass}><option value="PENDING">Pending</option><option value="ACTIVE">In progress</option><option value="COMPLETED">Completed</option>{editingEnrollmentId && <option value="REJECTED">Revoked</option>}</select></label>
                <label className={labelClass}>Progress percentage<input type="number" min="0" max="100" value={enrollmentForm.progressPercentage} onChange={(event) => setEnrollmentForm((current) => ({ ...current, progressPercentage: event.target.value }))} className={inputClass} /></label>
                <label className={labelClass}>Completed modules<input type="number" min="0" value={enrollmentForm.completedModules} onChange={(event) => setEnrollmentForm((current) => ({ ...current, completedModules: event.target.value }))} className={inputClass} /></label>
                <label className={labelClass}>Total modules<input type="number" min="0" value={enrollmentForm.totalModules} onChange={(event) => setEnrollmentForm((current) => ({ ...current, totalModules: event.target.value }))} className={inputClass} /></label>
              </div>

              <label className={labelClass}>Last watched module<input value={enrollmentForm.lastWatchedModule} onChange={(event) => setEnrollmentForm((current) => ({ ...current, lastWatchedModule: event.target.value }))} className={inputClass} /></label>

              <footer className="flex flex-col-reverse gap-2 border-t border-white/[0.08] pt-4 sm:flex-row sm:justify-end">
                <button type="button" onClick={closeEnrollmentModal} className="min-h-10 rounded-lg border border-white/[0.1] px-4 text-sm font-medium text-gray-300 transition-colors hover:bg-white/[0.05]">Cancel</button>
                <button type="submit" disabled={isSavingEnrollment} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-sky-200 px-4 text-sm font-bold text-[#07121b] transition-colors hover:bg-sky-100 disabled:cursor-wait disabled:opacity-60"><Save className="h-4 w-4" aria-hidden="true" /> {isSavingEnrollment ? 'Saving…' : 'Save enrollment'}</button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm">
          <section role="dialog" aria-modal="true" aria-labelledby="course-modal-title" className="my-auto max-h-[calc(100dvh-2rem)] w-full max-w-3xl overflow-y-auto rounded-2xl border border-amber-300/20 bg-[#080a08] p-5 shadow-[0_20px_60px_rgba(0,0,0,0.6)] sm:rounded-3xl sm:p-7">
            <header className="mb-5 flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
              <div>
                <h2 id="course-modal-title" className="text-lg font-bold text-white">{editingCourseId ? 'Edit course' : 'Add course'}</h2>
                <p className="mt-1 text-xs text-gray-400">Fields follow the public Academy course record.</p>
              </div>
              <button type="button" onClick={closeCourseModal} aria-label="Close dialog" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-white/[0.06] hover:text-white"><X className="h-4 w-4" aria-hidden="true" /></button>
            </header>

            <form onSubmit={handleSaveCourse} className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={labelClass}>Course title<input required value={courseForm.title} onChange={(event) => setCourseForm((current) => ({ ...current, title: event.target.value }))} className={inputClass} /></label>
                <label className={labelClass}>Category<input required list="academy-course-categories" value={courseForm.category} onChange={(event) => setCourseForm((current) => ({ ...current, category: event.target.value }))} className={inputClass} /><datalist id="academy-course-categories">{categories.map((category) => <option key={category} value={category} />)}</datalist></label>
                <label className={labelClass}>Level<input value={courseForm.level} onChange={(event) => setCourseForm((current) => ({ ...current, level: event.target.value }))} className={inputClass} /></label>
                <label className={labelClass}>Duration<input value={courseForm.duration} onChange={(event) => setCourseForm((current) => ({ ...current, duration: event.target.value }))} className={inputClass} /></label>
                <label className={labelClass}>Catalog badge<input value={courseForm.badge} onChange={(event) => setCourseForm((current) => ({ ...current, badge: event.target.value }))} className={inputClass} /></label>
                <label className={labelClass}>Price PKR<input required inputMode="decimal" value={courseForm.pricePKR} onChange={(event) => setCourseForm((current) => ({ ...current, pricePKR: event.target.value }))} placeholder="e.g. 15000" className={inputClass} /></label>
                <label className={labelClass}>Price USD (converted automatically)<input required readOnly value={convertPkrToUsd(courseForm.pricePKR, exchangeRate?.rate)} className={`${inputClass} cursor-not-allowed text-gray-400`} /></label>
                <div className="sm:col-span-2">
                  {exchangeRateError ? (
                    <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-300/20 bg-rose-300/[0.05] px-3 py-2 text-[11px] text-rose-200">
                      <span>{exchangeRateError}</span>
                      <button type="button" onClick={retryExchangeRate} disabled={exchangeRateLoading} className="font-bold underline underline-offset-2 disabled:opacity-50">
                        Retry rate
                      </button>
                    </div>
                  ) : exchangeRate ? (
                    <p role="status" className={`text-[11px] ${exchangeRate.stale ? 'text-amber-200' : 'text-gray-500'}`}>
                      1 USD = {exchangeRate.rate.toFixed(2)} PKR · Rate updated {new Date(exchangeRate.updatedAt).toLocaleString()}
                      {exchangeRate.stale ? ' · Showing a cached rate' : ''}
                    </p>
                  ) : (
                    <p role="status" className="text-[11px] text-gray-500">Loading the latest USD/PKR market rate…</p>
                  )}
                </div>
                <div className="space-y-2 rounded-xl border border-white/[0.08] bg-black/20 p-3 sm:col-span-2">
                  <span className="text-xs font-medium text-gray-300">Instructor profile</span>
                  <div className="flex items-center gap-3">
                    {courseForm.instructorAvatar ? (
                      <img src={courseForm.instructorAvatar} alt="" className="h-12 w-12 rounded-xl border border-amber-300/20 object-cover" />
                    ) : (
                      <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-xl border border-amber-300/20 bg-amber-300/10 text-sm font-bold text-amber-200">
                        {(courseForm.instructorName || 'I').trim().charAt(0).toUpperCase()}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">{courseForm.instructorName || 'Your account profile'}</p>
                      <p className="mt-1 text-[11px] text-gray-500">{editingCourseId ? 'Saved instructor profile for this course' : 'Fetched from your signed-in account'}</p>
                    </div>
                  </div>
                </div>
                <label className={labelClass}>Instructor role<input value={courseForm.instructorRole} onChange={(event) => setCourseForm((current) => ({ ...current, instructorRole: event.target.value }))} className={inputClass} /></label>
                <div className={labelClass}>
                  <span>Course thumbnail</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleThumbnailChange}
                    className="w-full rounded-lg border border-white/[0.1] bg-black/30 px-3 py-2 text-sm text-gray-300 file:mr-3 file:rounded-md file:border-0 file:bg-amber-300 file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-black hover:file:bg-amber-200"
                  />
                  {courseForm.thumbnail && (
                    <div className="relative mt-2 overflow-hidden rounded-lg border border-white/[0.1] bg-black/30">
                      <img src={courseForm.thumbnail} alt="Course thumbnail preview" className="h-32 w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => {
                          setCourseForm((current) => ({ ...current, thumbnail: '' }));
                          setThumbnailFile(null);
                        }}
                        className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-lg bg-black/80 text-gray-300 transition-colors hover:text-white"
                        aria-label="Remove thumbnail"
                        title="Remove thumbnail"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <label className={labelClass}>Course description<textarea required rows={3} value={courseForm.shortDesc} onChange={(event) => setCourseForm((current) => ({ ...current, shortDesc: event.target.value }))} className={`${inputClass} resize-y leading-relaxed`} /></label>

              <fieldset className="space-y-3">
                <legend className="text-xs font-semibold text-gray-200">Modules</legend>
                {courseForm.modules.map((module, index) => (
                  <div key={index} className="grid gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_130px_auto] sm:items-end">
                    <div className="space-y-3">
                      <label className={labelClass}>Module title<input required value={module.title} onChange={(event) => updateModule(index, 'title', event.target.value)} className={inputClass} /></label>
                      <label className={labelClass}>Module description<textarea rows={2} maxLength={2000} value={module.description || ''} onChange={(event) => updateModule(index, 'description', event.target.value)} className={`${inputClass} resize-y leading-relaxed`} /></label>
                    </div>
                    <label className={labelClass}>Video URL<input type="url" required value={module.videoUrl} onChange={(event) => setCourseForm((current) => ({ ...current, modules: current.modules.map((item, itemIndex) => itemIndex === index ? { ...item, videoUrl: event.target.value } : item) }))} className={inputClass} /></label>
                    <label className={labelClass}>Type<select value={module.type} onChange={(event) => updateModule(index, 'type', event.target.value)} className={inputClass}><option value="youtube">YouTube</option><option value="drive">Drive</option></select></label>
                    <button type="button" disabled={courseForm.modules.length === 1} onClick={() => setCourseForm((current) => ({ ...current, modules: current.modules.filter((_, itemIndex) => itemIndex !== index) }))} aria-label="Remove module" className="flex h-10 w-10 items-center justify-center rounded-lg text-rose-300 transition-colors hover:bg-rose-400/10 disabled:cursor-not-allowed disabled:opacity-30"><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
                  </div>
                ))}
                <button type="button" onClick={() => setCourseForm((current) => ({ ...current, modules: [...current.modules, { title: '', description: '', videoUrl: '', type: 'youtube' }] }))} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-white/[0.1] px-3 text-xs font-medium text-gray-300 transition-colors hover:border-amber-300/30 hover:text-amber-200"><Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add module</button>
              </fieldset>

              <footer className="flex flex-col-reverse gap-2 border-t border-white/[0.08] pt-4 sm:flex-row sm:justify-end">
                <button type="button" onClick={closeCourseModal} className="min-h-10 rounded-lg border border-white/[0.1] px-4 text-sm font-medium text-gray-300 transition-colors hover:bg-white/[0.05]">Cancel</button>
                <button type="submit" disabled={isSavingCourse} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-amber-300 px-4 text-sm font-bold text-black transition-colors hover:bg-amber-200 disabled:cursor-wait disabled:opacity-60"><Save className="h-4 w-4" aria-hidden="true" /> {isSavingCourse ? 'Saving…' : 'Save course'}</button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </div>
  );
};

export default AdminCourses;
