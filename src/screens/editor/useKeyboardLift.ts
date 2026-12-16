// src/screens/editor/useKeyboardLift.ts
import { useEffect, useRef, useState } from 'react';
import { Keyboard, type ViewInstance } from 'react-native';
import { nextLift } from './keyboardLift';

// بيرجّع رفعة (paddingBottom) تتحط على الشاشة عشان شريط الرموز يفضل فوق الكيبورد.
// بيقيس مكان الشريط الفعلي بعد ظهور الكيبورد، فبيشتغل سواء أندرويد رفع الشاشة بنفسه أو لأ.
export function useKeyboardLift(enabled: boolean, barRef: React.RefObject<ViewInstance | null>) {
  const [lift, setLift] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    if (!enabled) {
      setLift(0);
      return;
    }
    const clear = () => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
    };
    const showSub = Keyboard.addListener('keyboardDidShow', (e) => {
      const kbTop = e.endCoordinates.screenY;
      clear();
      [0, 160, 420].forEach((ms) => {
        timers.current.push(
          setTimeout(() => {
            barRef.current?.measureInWindow((_x, y, _w, h) => {
              if (typeof y === 'number' && typeof h === 'number') {
                setLift((prev) => nextLift(prev, y + h, kbTop));
              }
            });
          }, ms)
        );
      });
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      clear();
      setLift(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
      clear();
    };
  }, [enabled, barRef]);

  return lift;
}
