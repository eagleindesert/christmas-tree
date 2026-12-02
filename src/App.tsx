import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Eye,
  EyeOff,
  Music,
  RotateCcw,
  RotateCw,
  Snowflake,
  Sparkles,
  VolumeX,
  WandSparkles,
} from 'lucide-react';
import { TreeCanvas, TreeCanvasHandle } from './components/TreeCanvas';
import { SnowLevel, THEMES, ThemeId, TreeRenderMode } from './types';
import { TapTargetType } from './scene/TreeExperience';
import { musicBox } from './audio/musicBox';
import './App.css';

const THEME_ORDER: ThemeId[] = ['classic', 'aurora', 'rose', 'festival'];

const SNOW_LABELS: Record<SnowLevel, string> = {
  normal: '잔잔한 눈',
  heavy: '함박눈',
  off: '눈 끄기',
};

export function App() {
  const canvasRef = useRef<TreeCanvasHandle | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [theme, setTheme] = useState<ThemeId>('classic');
  const [renderMode, setRenderMode] = useState<TreeRenderMode>('hybrid');
  const [snowLevel, setSnowLevel] = useState<SnowLevel>('normal');
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [soundOn, setSoundOn] = useState<boolean>(false);
  const [uiHidden, setUiHidden] = useState<boolean>(false);
  const [paletteOpen, setPaletteOpen] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(
    '드래그로 회전 · 두 손가락 확대 · 트리 터치'
  );

  const flashStatus = useCallback((msg: string, duration = 1500) => {
    setStatusMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setStatusMessage(null);
    }, duration);
  }, []);

  // Sync Mobile Chrome status/address bar tint with active night sky theme
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', THEMES[theme].skyTop);
    }
  }, [theme]);

  // Auto-fade initial gesture whisper after 4.2 seconds
  useEffect(() => {
    toastTimerRef.current = window.setTimeout(() => {
      setStatusMessage(null);
    }, 4200);
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      musicBox.dispose();
    };
  }, []);

  const handleFirstGesture = useCallback(() => {
    setPaletteOpen(false);
  }, []);

  const handleTapTarget = useCallback((type: TapTargetType) => {
    setPaletteOpen(false);
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(type === 'star' ? [12, 26, 16] : 9);
      } catch {
        // Ignore if blocked
      }
    }
    musicBox.playTapChime(type === 'star');
  }, []);

  const handleSelectTheme = (id: ThemeId) => {
    setTheme(id);
    setPaletteOpen(false);
    flashStatus(THEMES[id].name);
  };

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    musicBox.setPlaying(next);
    flashStatus(next ? '재즈 징글벨 재생 ♪' : '음악 끄기');
  };

  const toggleRenderMode = () => {
    setPaletteOpen(false);
    setRenderMode((prev) => {
      const next = prev === 'hybrid' ? 'particles' : 'hybrid';
      flashStatus(next === 'particles' ? '홀로그램 파티클 트리' : '입체 오너먼트 트리');
      return next;
    });
  };

  const cycleSnow = () => {
    setPaletteOpen(false);
    setSnowLevel((prev) => {
      const next: SnowLevel =
        prev === 'normal' ? 'heavy' : prev === 'heavy' ? 'off' : 'normal';
      flashStatus(SNOW_LABELS[next]);
      return next;
    });
  };

  const toggleAutoRotate = () => {
    setPaletteOpen(false);
    setAutoRotate((prev) => {
      const next = !prev;
      flashStatus(next ? '자동 회전' : '회전 정지');
      return next;
    });
  };

  const handleStarWaveClick = () => {
    setPaletteOpen(false);
    canvasRef.current?.triggerStarWave();
    musicBox.playTapChime(true);
    flashStatus('별빛 파동 ✨');
  };

  const handleResetCamera = () => {
    setPaletteOpen(false);
    canvasRef.current?.resetCamera();
    flashStatus('시점 초기화');
  };

  const currentTheme = THEMES[theme];
  const snowDotCount = snowLevel === 'heavy' ? 2 : snowLevel === 'normal' ? 1 : 0;

  return (
    <main
      className="app-shell"
      style={{ '--accent': currentTheme.accentHex } as React.CSSProperties}
    >
      <div
        className="canvas-stage"
        onPointerDownCapture={() => {
          if (paletteOpen) setPaletteOpen(false);
        }}
      >
        <TreeCanvas
          ref={canvasRef}
          theme={theme}
          renderMode={renderMode}
          snowLevel={snowLevel}
          autoRotate={autoRotate}
          onTapTarget={handleTapTarget}
          onFirstGesture={handleFirstGesture}
        />
      </div>

      {/* Minimal Editorial Top Overlay */}
      <header className="top-bar">
        <div className={`title-mark ${uiHidden ? 'is-hidden' : ''}`}>
          <h1 className="title-script">Merry Christmas</h1>
        </div>

        <div className="top-utils">
          <button
            type="button"
            className={`util-orb ${soundOn ? 'is-on' : ''} ${uiHidden ? 'is-hidden' : ''}`}
            onClick={toggleSound}
            aria-label={soundOn ? '음악 끄기' : '재즈 징글벨 켜기'}
          >
            {soundOn ? <Music size={16} strokeWidth={1.75} /> : <VolumeX size={16} strokeWidth={1.75} />}
          </button>

          <button
            type="button"
            className={`util-orb ${uiHidden ? 'is-hidden' : ''}`}
            onClick={handleResetCamera}
            aria-label="시점 초기화"
          >
            <RotateCcw size={16} strokeWidth={1.75} />
          </button>

          <button
            type="button"
            className="util-orb"
            onClick={() => {
              setPaletteOpen(false);
              setUiHidden((prev) => !prev);
            }}
            aria-label={uiHidden ? 'UI 표시' : '몰입 모드'}
          >
            {uiHidden ? <Eye size={16} strokeWidth={1.75} /> : <EyeOff size={16} strokeWidth={1.75} />}
          </button>
        </div>
      </header>

      {/* Bottom Floating Liquid-Glass Capsule & Theme Swatch Popover */}
      <div className={`dock-anchor ${uiHidden ? 'is-hidden' : ''}`}>
        {/* Ephemeral Whisper Feedback Pill */}
        <div
          className={`whisper-pill ${statusMessage && !paletteOpen ? 'is-visible' : ''}`}
          role="status"
          aria-live="polite"
        >
          {statusMessage}
        </div>

        {/* Floating Jewel Theme Swatch Popover */}
        <div
          className={`swatch-popover ${paletteOpen ? 'is-open' : ''}`}
          role="radiogroup"
          aria-label="트리 조명 테마"
          aria-hidden={!paletteOpen}
        >
          {THEME_ORDER.map((id) => {
            const item = THEMES[id];
            const selected = theme === id;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={selected}
                className={`swatch-item ${selected ? 'is-selected' : ''}`}
                onClick={() => handleSelectTheme(id)}
              >
                <span
                  className="swatch-orb"
                  style={{
                    background: item.swatchGradient,
                    boxShadow: selected ? `0 0 16px ${item.accentHex}88` : 'none',
                  }}
                />
                <span className="swatch-name">{item.name}</span>
              </button>
            );
          })}
        </div>

        {/* Single-Row Sleek Liquid-Glass Control Capsule */}
        <nav className="glass-capsule" aria-label="트리 조작 도구">
          <button
            type="button"
            className={`cap-btn ${paletteOpen ? 'is-active' : ''}`}
            onClick={() => setPaletteOpen((prev) => !prev)}
            aria-label="조명 테마 변경"
            aria-expanded={paletteOpen}
          >
            <span
              className="theme-jewel"
              style={{
                background: currentTheme.swatchGradient,
                boxShadow: `0 0 12px ${currentTheme.accentHex}70`,
              }}
            />
          </button>

          <span className="cap-divider" aria-hidden="true" />

          <button
            type="button"
            className={`cap-btn ${renderMode === 'particles' ? 'is-active' : ''}`}
            onClick={toggleRenderMode}
            aria-label="입체·파티클 트리 전환"
          >
            <Sparkles size={19} strokeWidth={1.65} />
            <span className={`cap-dot ${renderMode === 'particles' ? 'is-lit' : ''}`} />
          </button>

          <button
            type="button"
            className={`cap-btn ${snowLevel !== 'off' ? 'is-active' : ''}`}
            onClick={cycleSnow}
            aria-label={`눈 효과 (${SNOW_LABELS[snowLevel]})`}
          >
            <Snowflake size={19} strokeWidth={1.65} />
            <span className="cap-dots" aria-hidden="true">
              <span className={`cap-dot ${snowDotCount >= 1 ? 'is-lit' : ''}`} />
              <span className={`cap-dot ${snowDotCount >= 2 ? 'is-lit' : ''}`} />
            </span>
          </button>

          <button
            type="button"
            className={`cap-btn ${autoRotate ? 'is-active' : ''}`}
            onClick={toggleAutoRotate}
            aria-label={autoRotate ? '자동 회전 끄기' : '자동 회전 켜기'}
          >
            <RotateCw
              size={18}
              strokeWidth={1.65}
              className={autoRotate ? 'spin-hint' : ''}
            />
            <span className={`cap-dot ${autoRotate ? 'is-lit' : ''}`} />
          </button>

          <span className="cap-divider" aria-hidden="true" />

          <button
            type="button"
            className="cap-btn is-magic"
            onClick={handleStarWaveClick}
            aria-label="별빛 파동 발사"
          >
            <WandSparkles size={19} strokeWidth={1.7} />
          </button>
        </nav>
      </div>
    </main>
  );
}

export default App;
