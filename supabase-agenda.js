import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

export const SUPABASE_URL = 'https://tvrjxrfmjxhxmgyscovx.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_7a3VtyB5APOBe3hYuaiWww_ZIMkL5ZT';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

const CACHE_KEY = 'agna_nails_appointments_cache_v1';

export const SLOTS_BY_WEEKDAY = {
  1: ['08:00', '13:30', '15:30'], // Seg
  2: ['08:00', '13:30', '15:30'], // Ter
  3: ['08:00', '13:30', '15:30'], // Qua
  4: ['08:00', '13:30', '15:30'], // Qui
  5: ['08:00', '13:30', '15:30'], // Sex
  6: ['07:30', '09:00', '10:30'], // Sáb
  0: []                            // Dom
};

const WEEKDAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export async function fetchAppointments() {
  const { data, error } = await supabase
    .from('appointments')
    .select('*')
    .order('appt_date', { ascending: true })
    .order('appt_time', { ascending: true });

  if (error) {
    console.warn('Supabase indisponível, usando cache local:', error);
    return JSON.parse(localStorage.getItem(CACHE_KEY) || '[]');
  }

  const list = data || [];
  localStorage.setItem(CACHE_KEY, JSON.stringify(list));
  return list;
}

export async function setAppointmentStatus(id, status) {
  const { data, error } = await supabase
    .from('appointments')
    .update({ status })
    .eq('id', id)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function createInternalAppointment(appt) {
  const payload = {
    client_name: appt.client_name,
    client_phone: appt.client_phone || '',
    service: appt.service,
    price: Number(appt.price || 0),
    appt_date: appt.appt_date,
    appt_time: appt.appt_time,
    status: appt.status || 'Confirmado',
    source: 'interna',
    notes: appt.notes || ''
  };

  const { data, error } = await supabase
    .from('appointments')
    .insert(payload)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export function buildAvailabilityText(appointments, datesList) {
  const occupied = new Set(
    (appointments || [])
      .filter(item => ['Pendente', 'Confirmado'].includes(item.status))
      .map(item => `${item.appt_date}|${(item.appt_time || '').slice(0, 5)}`)
  );

  const lines = ['*Horários disponíveis — Agna Nails*'];

  for (const dateStr of datesList) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    const weekday = dateObj.getDay();
    const baseSlots = SLOTS_BY_WEEKDAY[weekday] || [];
    const freeSlots = baseSlots.filter(time => !occupied.has(`${dateStr}|${time}`));

    if (freeSlots.length) {
      const label = WEEKDAY_LABELS[weekday];
      const dd = String(d).padStart(2, '0');
      const mm = String(m).padStart(2, '0');
      lines.push(`• ${label} (${dd}/${mm}): ${freeSlots.join(', ')}`);
    }
  }

  return lines.join('\n');
}

export function subscribeAppointments(onChange) {
  return supabase
    .channel('agna-appointments-live')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'appointments' },
      async () => {
        const latest = await fetchAppointments();
        if (typeof onChange === 'function') onChange(latest);
      }
    )
    .subscribe();
}
