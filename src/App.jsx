
import React, { useState, useEffect } from 'react';
import { supabase } from './supabaseClient';

export default function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  // Auth states
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [authMessage, setAuthMessage] = useState('');

  // Logs & Form states
  const [logs, setLogs] = useState([]);
  const [workDate, setWorkDate] = useState(new Date().toISOString().split('T')[0]);
  const [hours, setHours] = useState('');
  const [description, setDescription] = useState('');
  const [submitStatus, setSubmitStatus] = useState('');

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session) fetchProfileAndLogs(session.user.id);
      else setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (session) fetchProfileAndLogs(session.user.id);
      else {
        setProfile(null);
        setLogs([]);
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  async function fetchProfileAndLogs(userId) {
    setLoading(true);
    const { data: profileData } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (profileData) {
      setProfile(profileData);
      if (profileData.role === 'admin') {
        const { data: allLogs } = await supabase
          .from('hour_logs')
          .select('*, profiles(full_name, email)')
          .order('work_date', { ascending: false });
        setLogs(allLogs || []);
      } else {
        const { data: myLogs } = await supabase
          .from('hour_logs')
          .select('*')
          .eq('student_id', userId)
          .order('work_date', { ascending: false });
        setLogs(myLogs || []);
      }
    }
    setLoading(false);
  }

  async function handleAuth(e) {
    e.preventDefault();
    setAuthMessage('');
    if (isSignUp) {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName } },
      });
      if (error) setAuthMessage('שגיאה בהרשמה: ' + error.message);
      else setAuthMessage('נרשמת בהצלחה! אפשר להתחבר כעת (או לבדוק את המייל לאימות).');
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setAuthMessage('שגיאה בהתחברות: ' + error.message);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
  }

  async function handleSubmitHours(e) {
    e.preventDefault();
    setSubmitStatus('');
    const { error } = await supabase.from('hour_logs').insert([
      {
        student_id: session.user.id,
        work_date: workDate,
        hours: parseFloat(hours),
        description,
      },
    ]);

    if (error) {
      setSubmitStatus('שגיאה בשליחה: ' + error.message);
    } else {
      setSubmitStatus('השעות נשלחו בהצלחה וממתינות לאישור מנהל!');
      setHours('');
      setDescription('');
      fetchProfileAndLogs(session.user.id);
    }
  }

  async function handleUpdateStatus(logId, newStatus) {
    const note = newStatus === 'rejected' ? prompt('סיבת דחייה / הערה לסטודנט (אופציונלי):') || '' : '';
    const { error } = await supabase
      .from('hour_logs')
      .update({ status: newStatus, admin_note: note })
      .eq('id', logId);

    if (!error) fetchProfileAndLogs(session.user.id);
  }

  if (loading) {
    return (
      <div dir="rtl" style={styles.container}>
        <p style={{ textAlign: 'center', marginTop: '50px' }}>טוען נתונים...</p>
      </div>
    );
  }

  // מסך התחברות / הרשמה
  if (!session) {
    return (
      <div dir="rtl" style={styles.container}>
        <div style={styles.card}>
          <h2 style={{ textAlign: 'center', marginBottom: '20px' }}>
            {isSignUp ? 'הרשמה למערכת שעות למלגאים' : 'התחברות למערכת שעות'}
          </h2>
          <form onSubmit={handleAuth} style={styles.form}>
            {isSignUp && (
              <input
                type="text"
                placeholder="שם מלא"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                style={styles.input}
              />
            )}
            <input
              type="email"
              placeholder="כתובת אימייל"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              style={styles.input}
            />
            <input
              type="password"
              placeholder="סיסמה (לפחות 6 תווים)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              style={styles.input}
            />
            <button type="submit" style={styles.button}>
              {isSignUp ? 'הרשמה' : 'כניסה'}
            </button>
          </form>
          {authMessage && <p style={{ color: '#2563eb', textAlign: 'center', marginTop: '10px' }}>{authMessage}</p>}
          <p style={{ textAlign: 'center', marginTop: '15px' }}>
            <button
              onClick={() => { setIsSignUp(!isSignUp); setAuthMessage(''); }}
              style={styles.linkButton}
            >
              {isSignUp ? 'כבר יש לך חשבון? התחבר/י כאן' : 'עדיין לא נרשמת? להרשמה לחץ/י כאן'}
            </button>
          </p>
        </div>
      </div>
    );
  }

  const totalApproved = logs
    .filter((l) => l.status === 'approved')
    .reduce((sum, l) => sum + Number(l.hours), 0);
  const totalPending = logs
    .filter((l) => l.status === 'pending')
    .reduce((sum, l) => sum + Number(l.hours), 0);

  return (
    <div dir="rtl" style={styles.container}>
      <header style={styles.header}>
        <div>
          <h1 style={{ margin: 0, fontSize: '22px' }}>מערכת דיווח שעות למלגאים</h1>
          <p style={{ margin: '4px 0 0', color: '#555', fontSize: '14px' }}>
            שלום, {profile?.full_name || session.user.email} ({profile?.role === 'admin' ? 'מנהל' : 'סטודנט'})
          </p>
        </div>
        <button onClick={handleLogout} style={styles.logoutBtn}>התנתקות</button>
      </header>

      {/* כרטיסי סיכום */}
      <div style={styles.statsRow}>
        <div style={{ ...styles.statCard, borderRight: '4px solid #16a34a' }}>
          <div style={styles.statLabel}>שעות מאושרות</div>
          <div style={styles.statValue}>{totalApproved}</div>
        </div>
        <div style={{ ...styles.statCard, borderRight: '4px solid #eab308' }}>
          <div style={styles.statLabel}>ממתינות לאישור</div>
          <div style={styles.statValue}>{totalPending}</div>
        </div>
      </div>

      {/* טופס הגשת שעות (לסטודנט בלבד) */}
      {profile?.role !== 'admin' && (
        <div style={styles.card}>
          <h3 style={{ marginTop: 0 }}>דיווח שעות חדש</h3>
          <form onSubmit={handleSubmitHours} style={styles.formRow}>
            <input
              type="date"
              value={workDate}
              onChange={(e) => setWorkDate(e.target.value)}
              required
              style={styles.input}
            />
            <input
              type="number"
              step="0.5"
              min="0.5"
              placeholder="מספר שעות (למשל 3.5)"
              value={hours}
              onChange={(e) => setHours(e.target.value)}
              required
              style={styles.input}
            />
            <input
              type="text"
              placeholder="תיאור הפעילות"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              style={{ ...styles.input, flex: 2 }}
            />
            <button type="submit" style={styles.button}>שלח לאישור</button>
          </form>
          {submitStatus && <p style={{ color: '#16a34a', marginTop: '10px' }}>{submitStatus}</p>}
        </div>
      )}

      {/* טבלת דיווחים */}
      <div style={styles.card}>
        <h3 style={{ marginTop: 0 }}>
          {profile?.role === 'admin' ? 'כל דיווחי הסטודנטים' : 'היסטוריית הדיווחים שלי'}
        </h3>
        <div style={{ overflowX: 'auto' }}>
          <table style={styles.table}>
            <thead>
              <tr>
                {profile?.role === 'admin' && <th style={styles.th}>סטודנט</th>}
                <th style={styles.th}>תאריך</th>
                <th style={styles.th}>שעות</th>
                <th style={styles.th}>תיאור</th>
                <th style={styles.th}>סטטוס</th>
                <th style={styles.th}>הערת מנהל</th>
                {profile?.role === 'admin' && <th style={styles.th}>פעולות</th>}
              </tr>
            </thead>
            <tbody>
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={profile?.role === 'admin' ? 7 : 5} style={{ textAlign: 'center', padding: '20px', color: '#777' }}>
                    עדיין אין דיווחים במערכת
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id}>
                    {profile?.role === 'admin' && (
                      <td style={styles.td}>
                        {log.profiles?.full_name || 'ללא שם'}<br />
                        <small style={{ color: '#666' }}>{log.profiles?.email}</small>
                      </td>
                    )}
                    <td style={styles.td}>{log.work_date}</td>
                    <td style={styles.td}><strong>{log.hours}</strong></td>
                    <td style={styles.td}>{log.description}</td>
                    <td style={styles.td}>
                      <span style={{
                        padding: '4px 8px',
                        borderRadius: '12px',
                        fontSize: '12px',
                        fontWeight: 'bold',
                        background: log.status === 'approved' ? '#dcfce7' : log.status === 'rejected' ? '#fee2e2' : '#fef9c3',
                        color: log.status === 'approved' ? '#166534' : log.status === 'rejected' ? '#991b1b' : '#854d0e',
                      }}>
                        {log.status === 'approved' ? 'אושר' : log.status === 'rejected' ? 'נדחה' : 'ממתין'}
                      </span>
                    </td>
                    <td style={styles.td}>{log.admin_note || '-'}</td>
                    {profile?.role === 'admin' && (
                      <td style={styles.td}>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          {log.status !== 'approved' && (
                            <button onClick={() => handleUpdateStatus(log.id, 'approved')} style={styles.approveBtn}>אשר</button>
                          )}
                          {log.status !== 'rejected' && (
                            <button onClick={() => handleUpdateStatus(log.id, 'rejected')} style={styles.rejectBtn}>דחה</button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

const styles = {
  container: { maxWidth: '1000px', margin: '0 auto', padding: '20px', fontFamily: 'system-ui, -apple-system, sans-serif', color: '#1f2937' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '1px solid #e5e7eb', paddingBottom: '15px' },
  card: { background: '#fff', borderRadius: '10px', padding: '20px', marginBottom: '20px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', border: '1px solid #f1f5f9' },
  form: { display: 'flex', flexDirection: 'column', gap: '12px', maxWidth: '400px', margin: '0 auto' },
  formRow: { display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' },
  input: { padding: '10px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px', flex: 1, minWidth: '140px' },
  button: { padding: '10px 20px', background: '#2563eb', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold', fontSize: '14px' },
  linkButton: { background: 'none', border: 'none', color: '#2563eb', cursor: 'pointer', textDecoration: 'underline', fontSize: '14px' },
  logoutBtn: { padding: '8px 16px', background: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', borderRadius: '6px', cursor: 'pointer' },
  statsRow: { display: 'flex', gap: '15px', marginBottom: '20px', flexWrap: 'wrap' },
  statCard: { flex: 1, minWidth: '180px', background: '#fff', padding: '16px 20px', borderRadius: '10px', boxShadow: '0 1px 3px rgba(0,0,0,0.06)' },
  statLabel: { fontSize: '14px', color: '#64748b' },
  statValue: { fontSize: '28px', fontWeight: 'bold', marginTop: '4px' },
  table: { width: '100%', borderCollapse: 'collapse', textAlign: 'right', fontSize: '14px' },
  th: { borderBottom: '2px solid #e2e8f0', padding: '10px 8px', color: '#475569' },
  td: { borderBottom: '1px solid #f1f5f9', padding: '10px 8px', verticalAlign: 'middle' },
  approveBtn: { padding: '5px 10px', background: '#16a34a', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '12px' },
  rejectBtn: { padding: '5px 10px', background: '#dc2626', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '12px' },
};
