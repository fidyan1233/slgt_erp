import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api';

// Is browser mein jis ne last entry ki uska naam yaad rakhna (Issued By / Received By ke liye)
export const getMe = () => {
  try { return localStorage.getItem('slgt_me') || ''; } catch { return ''; }
};
export const setMe = (v) => {
  try { if (v) localStorage.setItem('slgt_me', v); } catch { /* ignore */ }
};

// Oil types + stock, aur naam / crane / category ki suggestions
export function useOilMeta() {
  const [oils, setOils] = useState([]);
  const [sugg, setSugg] = useState({ people: [], cranes: [], categories: [], suppliers: [] });

  const reload = useCallback(
    () =>
      Promise.all([api.get('/oil/types'), api.get('/oil/suggestions')])
        .then(([o, s]) => { setOils(o); setSugg(s); })
        .catch(() => {}),
    []
  );
  useEffect(() => { reload(); }, [reload]);

  return { oils, sugg, reload };
}

export function Datalist({ id, items }) {
  return (
    <datalist id={id}>
      {items.map((v) => <option key={v} value={v} />)}
    </datalist>
  );
}
