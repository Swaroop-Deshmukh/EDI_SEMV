export type Locale = 'en' | 'hi' | 'as';

export interface Translations {
  // Brand & Header
  appTitle: string;
  appSubtitle: string;
  searchPlaceholder: string;
  notifications: string;
  profile: string;
  role: string;
  systemReady: string;

  // Navigation
  navDashboard: string;
  navTenders: string;
  navInvestigations: string;
  navQueue: string;
  navCases: string;
  navCreateCase: string;
  navBuyers: string;
  navVendors: string;
  navNetwork: string;
  navReports: string;
  navAuditLog: string;
  navSettings: string;

  // Dashboard & Metrics
  totalTenders: string;
  totalVolume: string;
  elevatedRiskNotices: string;
  averageRiskScore: string;
  riskDistribution: string;
  historicalTrends: string;

  // Risk Bands
  riskLow: string;
  riskMedium: string;
  riskHigh: string;
  riskCritical: string;

  // Status
  statusOpen: string;
  statusUnderReview: string;
  statusEscalated: string;
  statusClosed: string;

  // Common Actions
  exportCsv: string;
  exportPdf: string;
  filter: string;
  search: string;
  clear: string;
  loading: string;
  error: string;
  retry: string;
  emptyResults: string;
  dataNotAvailable: string;
  viewDetails: string;
  createCase: string;
  addNote: string;
  attachEvidence: string;
  escalate: string;
  close: string;
  save: string;
}

export const translations: Record<Locale, Translations> = {
  en: {
    appTitle: 'Public Procurement Auditor',
    appSubtitle: 'State Procurement Anomaly Detection Cell',
    searchPlaceholder: 'Search tender title, OCID, or procuring entity...',
    notifications: 'Notifications',
    profile: 'Officer Profile',
    role: 'Audit Role',
    systemReady: 'Live System Connected',

    navDashboard: 'Executive Dashboard',
    navTenders: 'Tenders & Notices',
    navInvestigations: 'Investigations',
    navQueue: 'Anomaly Queue',
    navCases: 'Active Cases',
    navCreateCase: 'Initiate Investigation',
    navBuyers: 'Procuring Entities',
    navVendors: 'Vendor Registry',
    navNetwork: 'Network Analysis',
    navReports: 'Audit Dossiers',
    navAuditLog: 'System Audit Log',
    navSettings: 'System Settings',

    totalTenders: 'Total Tenders Monitored',
    totalVolume: 'Total Estimated Value',
    elevatedRiskNotices: 'Elevated Risk Notices',
    averageRiskScore: 'Average Portfolio Risk',
    riskDistribution: 'Calibrated Risk Distribution',
    historicalTrends: 'Procurement Volume Trends',

    riskLow: 'Low Risk',
    riskMedium: 'Medium Risk',
    riskHigh: 'High Risk',
    riskCritical: 'Critical Risk',

    statusOpen: 'Open',
    statusUnderReview: 'Under Review',
    statusEscalated: 'Escalated',
    statusClosed: 'Closed',

    exportCsv: 'Export CSV',
    exportPdf: 'Export PDF Dossier',
    filter: 'Filter Records',
    search: 'Search',
    clear: 'Clear Filters',
    loading: 'Loading live records...',
    error: 'Failed to load records from backend',
    retry: 'Retry Request',
    emptyResults: 'No records matching search criteria',
    dataNotAvailable: 'Data not available yet',
    viewDetails: 'View Details',
    createCase: 'Create Case',
    addNote: 'Add Note',
    attachEvidence: 'Attach Evidence',
    escalate: 'Escalate to Senior Officer',
    close: 'Close Investigation',
    save: 'Save Changes',
  },

  hi: {
    appTitle: 'सार्वजनिक खरीद लेखापरीक्षक',
    appSubtitle: 'राज्य खरीद विसंगति जांच प्रकोष्ठ',
    searchPlaceholder: 'निविदा शीर्षक, OCID, या क्रय विभाग खोजें...',
    notifications: 'सूचनाएं',
    profile: 'अधिकारी प्रोफ़ाइल',
    role: 'लेखापरीक्षा भूमिका',
    systemReady: 'लाइव सिस्टम कनेक्टेड',

    navDashboard: 'मुख्य डैशबोर्ड',
    navTenders: 'निविदाएं और सूचनाएं',
    navInvestigations: 'जांच कार्य',
    navQueue: 'विसंगति कतार',
    navCases: 'सक्रिय मामले',
    navCreateCase: 'नई जांच दर्ज करें',
    navBuyers: 'क्रय विभाग व निकाय',
    navVendors: 'विक्रेता पंजी',
    navNetwork: 'नेटवर्क विश्लेषण',
    navReports: 'लेखापरीक्षा रिपोर्ट',
    navAuditLog: 'सिस्टम ऑडिट लॉग',
    navSettings: 'सिस्टम सेटिंग्स',

    totalTenders: 'कुल मॉनिटर की गई निविदाएं',
    totalVolume: 'कुल अनुमानित मूल्य',
    elevatedRiskNotices: 'उच्च जोखिम सूचनाएं',
    averageRiskScore: 'औसत जोखिम स्कोर',
    riskDistribution: 'जोखिम स्तर वितरण',
    historicalTrends: 'खरीद मूल्य रुझान',

    riskLow: 'निम्न जोखिम',
    riskMedium: 'मध्यम जोखिम',
    riskHigh: 'उच्च जोखिम',
    riskCritical: 'अति-गंभीर जोखिम',

    statusOpen: 'खुला',
    statusUnderReview: 'समीक्षाधीन',
    statusEscalated: 'उच्चाधिकारी को प्रेषित',
    statusClosed: 'समाप्त',

    exportCsv: 'CSV निर्यात करें',
    exportPdf: 'PDF रिपोर्ट डाउनलोड करें',
    filter: 'फ़िल्टर करें',
    search: 'खोजें',
    clear: 'फ़िल्टर हटाएं',
    loading: 'लाइव डेटा लोड हो रहा है...',
    error: 'सर्वर से डेटा लोड करने में त्रुटि',
    retry: 'पुनः प्रयास करें',
    emptyResults: 'कोई परिणाम नहीं मिला',
    dataNotAvailable: 'डेटा अभी उपलब्ध नहीं है',
    viewDetails: 'विवरण देखें',
    createCase: 'जांच शुरू करें',
    addNote: 'टिप्पणी जोड़ें',
    attachEvidence: 'साक्ष्य संलग्न करें',
    escalate: 'वरिष्ठ अधिकारी को भेजें',
    close: 'जांच बंद करें',
    save: 'सहेजें',
  },

  as: {
    appTitle: 'ৰাজহুৱা ক্ৰয় নিৰীক্ষক',
    appSubtitle: 'ৰাজ্যিক ক্ৰয় অনুসন্ধান শাখা',
    searchPlaceholder: 'নিবিদাৰ শিৰোনাম, OCID বা ক্ৰেতা বিভাগ সন্ধান কৰক...',
    notifications: 'জাননীসমূহ',
    profile: 'বিষয়াৰ প্ৰফাইল',
    role: 'নিৰীক্ষণ পদবী',
    systemReady: 'প্ৰত্যক্ষ প্ৰণালী সংযোজিত',

    navDashboard: 'মুখ্য ডেচব\'ৰ্ড',
    navTenders: 'নিবিদা আৰু জাননীসমূহ',
    navInvestigations: 'অনুসন্ধানসমূহ',
    navQueue: 'অস্বাভাৱিক ক্ৰয় শাৰী',
    navCases: 'সক্ৰিয় গোচৰসমূহ',
    navCreateCase: 'নতুন তদন্ত আৰম্ভ কৰক',
    navBuyers: 'ক্ৰয় কৰ্তৃপক্ষসমূহ',
    navVendors: 'বিক্ৰেতা পঞ্জী',
    navNetwork: 'নেটৱৰ্ক বিশ্লেষণ',
    navReports: 'হিচাপ পৰীক্ষা প্ৰতিবেদন',
    navAuditLog: 'প্ৰণালী অডিট লগ',
    navSettings: 'প্ৰণালী ছেটিংছ',

    totalTenders: 'মুঠ পৰ্যবেক্ষিত নিবিদা',
    totalVolume: 'মুঠ আনুমানিক মূল্য',
    elevatedRiskNotices: 'উচ্চ বিপদজনক জাননী',
    averageRiskScore: 'গড় বিপদজনক মান',
    riskDistribution: 'বিপদৰ মাত্ৰা বিভাজন',
    historicalTrends: 'ক্ৰয় মূল্যৰ গতিধাৰা',

    riskLow: 'নিম্ন বিপদ',
    riskMedium: 'মধ্যম বিপদ',
    riskHigh: 'উচ্চ বিপদ',
    riskCritical: 'চৰম বিপদজনক',

    statusOpen: 'মুক্ত',
    statusUnderReview: 'পুনৰীক্ষণত আছে',
    statusEscalated: 'ঊৰ্ধ্বতম বিষয়াৰ ওচৰলৈ প্ৰেৰিত',
    statusClosed: 'সমাপ্ত',

    exportCsv: 'CSV ৰপ্তানি কৰক',
    exportPdf: 'PDF প্ৰতিবেদন সংগ্ৰহ কৰক',
    filter: 'প্ৰস্তাব ফিল্টাৰ কৰক',
    search: 'সন্ধান কৰক',
    clear: 'ফিল্টাৰ পৰিষ্কাৰ কৰক',
    loading: 'তথ্য লোড হৈ আছে...',
    error: 'ছাৰ্ভাৰৰ পৰা তথ্য লোড কৰাত ব্যৰ্থ',
    retry: 'পুনৰ চেষ্টা কৰক',
    emptyResults: 'কোনো ফলাফল পোৱা নগ\'ল',
    dataNotAvailable: 'তথ্য এতিয়াও উপলব্ধ নহয়',
    viewDetails: 'বিৱৰণ চাওক',
    createCase: 'গোচৰ সৃষ্টি কৰক',
    addNote: 'মন্তব্য সংযোগ কৰক',
    attachEvidence: 'প্ৰমাণ সংলগ্ন কৰক',
    escalate: 'ঊৰ্ধ্বতম বিষয়ালৈ প্ৰেৰণ কৰক',
    close: 'তদন্ত বন্ধ কৰক',
    save: 'সংৰক্ষণ কৰক',
  },
};
