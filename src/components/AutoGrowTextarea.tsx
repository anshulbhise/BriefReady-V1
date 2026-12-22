import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type TextareaHTMLAttributes,
} from 'react';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export interface AutoGrowTextareaProps extends Omit<
  TextareaHTMLAttributes<HTMLTextAreaElement>,
  'rows'
> {
  readonly value: string;
}

/**
 * Controlled textarea that starts at one line tall (min 40px) and synchronously
 * adjusts its height to match content without height animations or drag handles.
 */
export function AutoGrowTextarea({ value, className = '', ...rest }: AutoGrowTextareaProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const adjustHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el) {
      return;
    }

    el.style.height = 'auto';
    const styles = window.getComputedStyle(el);
    const borderY =
      (Number.parseFloat(styles.borderTopWidth) || 0) +
      (Number.parseFloat(styles.borderBottomWidth) || 0);
    el.style.height = `${Math.ceil(el.scrollHeight + borderY)}px`;
  }, []);

  useIsomorphicLayoutEffect(() => {
    adjustHeight();
  }, [value, adjustHeight]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) {
      return;
    }

    const observedTarget = el.parentElement ?? el;
    let lastWidth = observedTarget.getBoundingClientRect().width;

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) {
          return;
        }
        const nextWidth = entry.contentRect.width;
        if (Math.abs(nextWidth - lastWidth) > 0.5) {
          lastWidth = nextWidth;
          adjustHeight();
        }
      });
      observer.observe(observedTarget);
      return () => observer.disconnect();
    }

    const handleWindowResize = () => {
      const nextWidth = observedTarget.getBoundingClientRect().width;
      if (Math.abs(nextWidth - lastWidth) > 0.5) {
        lastWidth = nextWidth;
        adjustHeight();
      }
    };
    window.addEventListener('resize', handleWindowResize);
    return () => window.removeEventListener('resize', handleWindowResize);
  }, [adjustHeight]);

  return (
    <textarea
      ref={textareaRef}
      rows={1}
      value={value}
      className={`field-control min-h-[2.5rem] resize-none overflow-hidden leading-relaxed ${className}`.trim()}
      {...rest}
    />
  );
}
