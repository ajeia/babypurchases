import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showManualGuide, setShowManualGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          compact
            ? 'min-h-[44px] inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-xs font-semibold whitespace-nowrap shrink-0 active:scale-[0.98] transition-all'
            : 'w-full min-h-[48px] inline-flex items-center justify-center gap-2.5 px-4 py-3 rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-sm font-semibold active:scale-[0.98] transition-all'
        }
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Установить на телефон</span>
      </button>
    );
  }

  if (compact) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowManualGuide(true)}
        className="w-full min-h-[48px] inline-flex items-center justify-center gap-2.5 px-4 py-3 rounded-xl border border-[#B8AEE3]/50 bg-[#FEFDF9] text-[#232642] text-sm font-medium hover:bg-[#FADCFE]/25 active:scale-[0.98] transition-all"
      >
        <Smartphone className="w-4 h-4 text-[#838BCC] shrink-0" />
        <span>Как установить на телефон</span>
      </button>

      {showManualGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#232642]/45 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setShowManualGuide(false)}
        >
          <div
            className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-[#FEFDF9] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4">
              <h3 className="font-display text-lg font-semibold text-[#232642]">
                {isIOS ? 'Установка на iPhone' : 'Установка на Android'}
              </h3>
              <button
                type="button"
                onClick={() => setShowManualGuide(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#5D6182] hover:bg-[#B8AEE3]/20"
                aria-label="Закрыть"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {isIOS ? (
              <ol className="mt-4 space-y-2.5 text-sm text-[#5D6182] leading-relaxed">
                <li>1. Откройте сайт в браузере Safari.</li>
                <li>2. Нажмите кнопку «Поделиться» внизу экрана.</li>
                <li>3. Выберите «На экран „Домой“».</li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-2.5 text-sm text-[#5D6182] leading-relaxed">
                <li>1. Откройте приложение в браузере Chrome на Android.</li>
                <li>2. Нажмите на три точки в правом верхнем углу браузера.</li>
                <li>3. Выберите «Добавить на гл. экран» или «Установить приложение» — оно появится как отдельное приложение и будет работать офлайн.</li>
              </ol>
            )}
            <button
              type="button"
              onClick={() => setShowManualGuide(false)}
              className="mt-6 w-full min-h-[44px] rounded-xl bg-[#838BCC] hover:bg-[#6E76BF] text-[#FEFDF9] text-sm font-semibold"
            >
              Понятно
            </button>
          </div>
        </div>
      )}
    </>
  );
};
