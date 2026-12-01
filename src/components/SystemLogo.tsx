import { useState } from 'react';
import { GraduationCap } from 'lucide-react';

interface SystemLogoProps {
  size?: 'sm' | 'md';
}

export function SystemLogo({ size = 'md' }: SystemLogoProps) {
  const [failed, setFailed] = useState(false);
  const dim = size === 'sm' ? 'w-8 h-8' : 'w-9 h-9';

  if (failed) {
    return (
      <div className={`${dim} rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0`}>
        <GraduationCap className="w-4.5 h-4.5" />
      </div>
    );
  }

  return (
    <img
      src="/assets/aistudio/image_3aacf46a.png"
      alt="Logo Trường Đại học Hải Phòng - StudyMate AI"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${dim} rounded-full object-contain bg-white p-0.5 border border-slate-200 dark:border-slate-700 shrink-0`}
    />
  );
}
