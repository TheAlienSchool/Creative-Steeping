import { useEffect, useState } from 'react';

// True on phone-width screens (768px and narrower); follows the screen as it rotates or resizes.
const PHONE = '(max-width: 768px)';

export function useIsPhone() {
  const [isPhone, setIsPhone] = useState(() => typeof window !== 'undefined' && window.matchMedia(PHONE).matches);
  useEffect(() => {
    const mq = window.matchMedia(PHONE);
    const sync = () => setIsPhone(mq.matches);
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  return isPhone;
}

