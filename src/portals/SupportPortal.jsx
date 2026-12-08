import React, { useState } from 'react';
import {
  Calendar,
  Clock,
  MessageSquarePlus,
  Shield,
} from 'lucide-react';
import { RoleShell } from '../components/SharedUI';
import AttendanceBoard from '../components/AttendanceBoard';
import ShiftDutyWorkspace from '../components/ShiftDutyWorkspace';
import WeeklyShiftCalendar from '../components/WeeklyShiftCalendar';
import FeedbackWorkspace from '../components/FeedbackWorkspace';

export default function SupportPortal({
  session,
  onQuickSwitchRole,
  onSelectProfile,
  onOpenLogin,
  onLogout,
  notifications,
  onMarkNotificationsRead,
  lang,
  showToast,
}) {
  const [activeTab, setActiveTab] = useState('overview');
  const [searchQuery, setSearchQuery] = useState('');

  const activeProfile = session?.activeProfile || {
    id: 'BV001',
    name: 'Lê Văn Cường',
    title: 'Bảo vệ',
    shift_rule: 'Đăng ký ca',
  };

  const isSecurity = activeProfile.title === 'Bảo vệ';

  const navItems = [
    { id: 'overview', label: 'Chấm công & Trực ca', icon: Shield },
    { id: 'schedule', label: 'Lịch & Đăng ký ca', icon: Calendar },
    { id: 'attendance', label: 'Lịch sử chấm công', icon: Clock },
    { id: 'feedback', label: 'Góp ý kiến', icon: MessageSquarePlus },
  ];

  const tabTitles = {
    overview: isSecurity ? 'Bảo vệ – Chấm công & Trực an ninh' : 'Tạp vụ – Chấm công & Vệ sinh / Rửa chén',
    schedule: 'Lịch làm việc & Đăng ký ca (Bảo vệ / Tạp vụ)',
    attendance: 'Lịch sử Check-in / Check-out cá nhân',
    feedback: 'Góp ý kiến trực tiếp',
  };

  const tabSubtitles = {
    overview: isSecurity
      ? 'Thực hiện Check-in / Check-out đúng giờ ca, hoàn thành checklist an ninh – bãi xe và theo dõi lịch trực.'
      : 'Thực hiện Check-in / Check-out đúng giờ ca, hoàn thành checklist dọn vệ sinh – rửa chén và theo dõi lịch trực.',
    schedule:
      'Xem lịch phân ca 7 ngày và đăng ký ca làm việc cho vị trí Bảo vệ (1–2 người/ca) hoặc Tạp vụ (1–2 người/ca).',
    attendance: 'Tra cứu chi tiết toàn bộ lượt Check-in, Check-out và tổng thời lượng làm việc theo từng ca.',
    feedback: 'Gửi ý kiến đóng góp về dụng cụ vệ sinh, bãi xe, ca làm việc hoặc môi trường làm việc.',
  };

  return (
    <RoleShell
      roleTitle={tabTitles[activeTab] || tabTitles.overview}
      roleSubtitle={tabSubtitles[activeTab] || tabSubtitles.overview}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      searchPlaceholder="Tìm lịch ca, lượt chấm công..."
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      session={session}
      onQuickSwitchRole={onQuickSwitchRole}
      onSelectProfile={onSelectProfile}
      onOpenLogin={onOpenLogin}
      onLogout={onLogout}
      notifications={notifications}
      onMarkNotificationsRead={onMarkNotificationsRead}
      lang={lang}
      showToast={showToast}
    >
      {/* TAB 1: OVERVIEW (CHECK-IN / CHECK-OUT + ROLE CHECKLIST + PERSONAL PAYROLL) */}
      {activeTab === 'overview' && (
        <ShiftDutyWorkspace
          employeeId={activeProfile.id}
          employeeName={activeProfile.name}
          employeeTitle={activeProfile.title}
          onOpenSchedule={() => setActiveTab('schedule')}
          onOpenFeedback={() => setActiveTab('feedback')}
          showToast={showToast}
        />
      )}

      {/* TAB 2: WEEKLY SCHEDULE & SHIFT REGISTRATION */}
      {activeTab === 'schedule' && (
        <WeeklyShiftCalendar
          employeeId={activeProfile.id}
          employeeName={activeProfile.name}
          employeeTitle={activeProfile.title}
          showToast={showToast}
        />
      )}

      {/* TAB 3: FULL PERSONAL ATTENDANCE HISTORY */}
      {activeTab === 'attendance' && (
        <AttendanceBoard
          mode="self"
          employeeId={activeProfile.id}
          employeeName={activeProfile.name}
          employeeTitle={activeProfile.title}
          allowSelfClock
          showToast={showToast}
        />
      )}

      {/* TAB 4: FEEDBACK */}
      {activeTab === 'feedback' && (
        <FeedbackWorkspace
          senderRole="SUPPORT"
          senderId={activeProfile.id}
          senderName={`${activeProfile.name} (${activeProfile.title})`}
          showToast={showToast}
        />
      )}
    </RoleShell>
  );
}
