import { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import { SnowLevel, ThemeId, TreeRenderMode } from '../types';
import { TapTargetType, TreeExperience } from '../scene/TreeExperience';

export interface TreeCanvasHandle {
  resetCamera: () => void;
  triggerStarWave: () => void;
}

interface TreeCanvasProps {
  theme: ThemeId;
  renderMode: TreeRenderMode;
  snowLevel: SnowLevel;
  autoRotate: boolean;
  onTapTarget?: (type: TapTargetType) => void;
  onFirstGesture?: () => void;
}

export const TreeCanvas = forwardRef<TreeCanvasHandle, TreeCanvasProps>(
  ({ theme, renderMode, snowLevel, autoRotate, onTapTarget, onFirstGesture }, ref) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const experienceRef = useRef<TreeExperience | null>(null);
    const callbacksRef = useRef({ onTapTarget, onFirstGesture });

    callbacksRef.current = { onTapTarget, onFirstGesture };

    useImperativeHandle(ref, () => ({
      resetCamera: () => experienceRef.current?.resetCamera(),
      triggerStarWave: () => experienceRef.current?.triggerStarWave(),
    }));

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const exp = new TreeExperience(container, {
        onTapTarget: (type) => callbacksRef.current.onTapTarget?.(type),
        onFirstGesture: () => callbacksRef.current.onFirstGesture?.(),
      });
      experienceRef.current = exp;

      return () => {
        exp.dispose();
        experienceRef.current = null;
      };
    }, []);

    useEffect(() => {
      experienceRef.current?.setTheme(theme);
    }, [theme]);

    useEffect(() => {
      experienceRef.current?.setRenderMode(renderMode);
    }, [renderMode]);

    useEffect(() => {
      experienceRef.current?.setSnowLevel(snowLevel);
    }, [snowLevel]);

    useEffect(() => {
      experienceRef.current?.setAutoRotate(autoRotate);
    }, [autoRotate]);

    return <div ref={containerRef} className="tree-canvas-container" />;
  }
);

TreeCanvas.displayName = 'TreeCanvas';
