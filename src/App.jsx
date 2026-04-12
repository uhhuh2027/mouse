import React, { useState, useEffect } from 'react';
import { HashRouter, Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import { Clock, Settings, Send, ImagePlus, Search, RefreshCw, LogOut, ChevronLeft, ChevronRight, Trash2, Edit3, X, MessageCircle, Heart, Bell, Plus } from 'lucide-react';

// ==========================================
// CONFIGURATION
// ==========================================
const API_URL = import.meta.env.VITE_GAS_API_URL || "https://script.google.com/macros/s/AKfycbwmsfrQEmpJSnfPtQuES020LWOnqPD2oDR6hdMQGPQu6aKlO78n2p6XIM52d9SDiJKg1Q/exec";

// ==========================================
// API SERVICE
// ==========================================
const api = {
  getUpdates: async (petId) => {
    try {
      const url = petId ? `${API_URL}?petId=${encodeURIComponent(petId)}` : API_URL;
      const resp = await fetch(url);
      const json = await resp.json();
      return json.data || [];
    } catch (e) {
      console.error(e);
      return [];
    }
  },
  postUpdate: async (payload) => {
    try {
      const resp = await fetch(API_URL, {
        method: "POST",
        body: JSON.stringify(payload),
        headers: { "Content-Type": "text/plain;charset=utf-8" },
      });
      return await resp.json();
    } catch (e) {
      console.error(e);
      throw e;
    }
  },
  editUpdate: async (payload) => {
    try {
      const resp = await fetch(API_URL, {
        method: "POST",
        body: JSON.stringify({ action: "edit", ...payload }),
        headers: { "Content-Type": "text/plain;charset=utf-8" },
      });
      return await resp.json();
    } catch (e) {
      console.error(e);
      throw e;
    }
  },
  deleteUpdate: async (id) => {
    try {
      const resp = await fetch(API_URL, {
        method: "POST",
        body: JSON.stringify({ action: "delete", id }),
        headers: { "Content-Type": "text/plain;charset=utf-8" },
      });
      return await resp.json();
    } catch (e) {
      console.error(e);
      throw e;
    }
  },
  postComment: async (id, comment) => {
    try {
      const resp = await fetch(API_URL, {
        method: "POST",
        body: JSON.stringify({ action: "comment", id, comment }),
        headers: { "Content-Type": "text/plain;charset=utf-8" },
      });
      return await resp.json();
    } catch (e) {
      console.error(e);
      throw e;
    }
  },
  toggleLike: async (id, liked) => {
    try {
      fetch(API_URL, {
        method: "POST",
        body: JSON.stringify({ action: "toggleLike", id, liked }),
        headers: { "Content-Type": "text/plain;charset=utf-8" },
      }); // Optimistic update, no await
    } catch (e) {
      console.error(e);
    }
  }
};

// ==========================================
// HELPER
// ==========================================
const getDisplayImageUrl = (url) => {
  if (!url) return '';
  if (url.includes('drive.google.com')) {
    const idMatch = url.match(/id=([^&]+)/);
    if (idMatch && idMatch[1]) {
      return `https://drive.google.com/thumbnail?id=${idMatch[1]}&sz=w1000`;
    }
    const dMatch = url.match(/file\/d\/([^\/]+)/);
    if (dMatch && dMatch[1]) {
      return `https://drive.google.com/thumbnail?id=${dMatch[1]}&sz=w1000`;
    }
  }
  return url;
};

// ==========================================
// PAGES & COMPONENTS
// ==========================================

const BottomNav = () => {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <nav className="bottom-nav">
      <a href="#" className={`nav-item ${location.pathname === '/' ? 'active' : ''}`} onClick={(e) => { e.preventDefault(); navigate('/'); }}>
        <Clock size={24} />
        <span>動態</span>
      </a>
      <a href="#" className={`nav-item ${location.pathname === '/admin' ? 'active' : ''}`} onClick={(e) => { e.preventDefault(); navigate('/admin'); }}>
        <Settings size={24} />
        <span>保母介面</span>
      </a>
    </nav>
  );
};

// ==========================================
// NOTIFICATIONS MODULE
// ==========================================
const useAdminNotifications = (allUpdates) => {
   const [lastReadTime, setLastReadTime] = useState(() => localStorage.getItem('admin_last_read_time') || new Date(0).toISOString());
   const [readLikes, setReadLikes] = useState(() => {
      try { return JSON.parse(localStorage.getItem('admin_read_likes') || "[]"); } catch(e){ return []; }
   });

   let notifications = [];
   const currentLikes = [];

   allUpdates.forEach(u => {
      let comments = [];
      try { comments = JSON.parse(u.Comments || "[]"); } catch(e) {}
      
      comments.forEach(c => {
         if (c.role === 'owner') {
            const isUnread = new Date(c.timestamp) > new Date(lastReadTime);
            notifications.push({ id: `c_${c.timestamp}`, type: 'comment', text: `🐹 飼主留言：「${c.text}」`, time: c.timestamp, isUnread });
         }
      });
      if (u.Likes) {
         currentLikes.push(u.ID);
         const isUnread = !readLikes.includes(u.ID);
         notifications.push({ id: `l_${u.ID}`, type: 'like', text: `❤️ 飼主對您的動態按了讚 (${u.PetID})`, time: u.Timestamp, isUnread });
      }
   });

   notifications.sort((a,b) => new Date(b.time) - new Date(a.time));
   notifications = notifications.slice(0, 40); // Keep last 40 history
   const unreadCount = notifications.filter(n => n.isUnread).length;

   const markAllRead = () => {
      const now = new Date().toISOString();
      localStorage.setItem('admin_last_read_time', now);
      localStorage.setItem('admin_read_likes', JSON.stringify(currentLikes));
      setLastReadTime(now);
      setReadLikes(currentLikes);
   };

   return { notifications, unreadCount, markAllRead };
};

const useOwnerNotifications = (updates, petId) => {
   const storageKey = `owner_last_read_time_${petId}`;
   const [lastReadTime, setLastReadTime] = useState(() => localStorage.getItem(storageKey) || new Date(Date.now() - 24*60*60*1000).toISOString());

   let notifications = [];

   updates.forEach(u => {
       const isUnreadPost = new Date(u.Timestamp) > new Date(lastReadTime);
       notifications.push({ id: `p_${u.ID}`, type: 'post', text: `✨ 保母發佈了全新動態！`, time: u.Timestamp, isUnread: isUnreadPost });
       
       let comments = [];
       try { comments = JSON.parse(u.Comments || "[]"); } catch(e) {}
       comments.forEach(c => {
         if (c.role === 'admin') {
            const isUnread = new Date(c.timestamp) > new Date(lastReadTime);
            notifications.push({ id: `c_${c.timestamp}`, type: 'reply', text: `🧑‍🍼 保母回覆：「${c.text}」`, time: c.timestamp, isUnread });
         }
       });
   });

   notifications.sort((a,b) => new Date(b.time) - new Date(a.time));
   notifications = notifications.slice(0, 40); // Keep last 40
   const unreadCount = notifications.filter(n => n.isUnread).length;

   const markAllRead = () => {
      const now = new Date().toISOString();
      localStorage.setItem(storageKey, now);
      setLastReadTime(now);
   };

   return { notifications, unreadCount, markAllRead };
};

const NotificationsModal = ({ isOpen, onClose, notifications, onMarkAllRead }) => {
   if (!isOpen) return null;
   return (
     <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.4)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, animation: 'fadeIn 0.2s' }}>
        <div className="glass-panel" style={{ width: '100%', maxWidth: 400, background: '#fff', display: 'flex', flexDirection: 'column', maxHeight: '70vh' }}>
           <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--surface-border)', paddingBottom: 16, marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                 <Bell size={20} color="var(--primary)" />
                 <h3 style={{ margin: 0, fontSize: '1.1rem' }}>新消息提醒</h3>
              </div>
              <button onClick={onClose} className="secondary" style={{ width: 32, height: 32, padding: 0, borderRadius: '50%' }}><X size={16}/></button>
           </div>
           <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
             {notifications.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '32px 0', color: 'var(--text-muted)', fontSize: '0.9rem' }}>目前沒有新消息喔！</div>
             ) : (
                notifications.map((n, i) => (
                   <div key={n.id || i} style={{ background: n.isUnread ? 'rgba(82, 209, 220, 0.1)' : 'transparent', padding: '12px 16px', borderRadius: 16, opacity: n.isUnread ? 1 : 0.6, border: n.isUnread ? '1px solid rgba(82, 209, 220, 0.3)' : '1px solid var(--surface-border)', position: 'relative' }}>
                      <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-main)', wordBreak: 'break-word', fontWeight: n.isUnread ? 700 : 400, display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
                        {n.isUnread && <span style={{display: 'inline-block', width: 6, height: 6, minWidth: 6, background: '#ef4444', borderRadius: '50%', marginTop: 6}}></span>}
                        <span>{n.text}</span>
                      </p>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginLeft: n.isUnread ? 12 : 0 }}>{new Date(n.time).toLocaleString('zh-TW')}</span>
                   </div>
                ))
             )}
           </div>
           {notifications.some(n => n.isUnread) && (
             <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--surface-border)' }}>
                <button onClick={() => { onMarkAllRead(); /* close automatically? Actually letting user see they gray out is good! */ }} style={{ width: '100%' }}>標示為已讀</button>
             </div>
           )}
        </div>
     </div>
   )
}

const BellButton = ({ count, onClick }) => (
   <button onClick={onClick} className="secondary" style={{ position: 'relative', width: 40, height: 40, padding: 0, borderRadius: '50%', background: '#f7f7f5', border: '1px solid rgba(0,0,0,0.05)', boxShadow: 'none' }}>
      <Bell size={20} color="var(--text-main)" />
      {count > 0 && (
         <span style={{ position: 'absolute', top: -2, right: -2, background: '#ef4444', color: '#fff', fontSize: '10px', fontWeight: 'bold', width: 18, height: 18, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid #fff' }}>
           {count > 9 ? '9+' : count}
         </span>
      )}
   </button>
);

const StatusPills = ({ extraData }) => {
  if (!extraData) return null;
  try {
    const data = typeof extraData === 'string' ? JSON.parse(extraData) : extraData;
    const pills = [];
    if (data.feed) pills.push('🥣 餵食');
    if (data.snack) pills.push('🍪 零食');
    if (data.sand) pills.push('🏖️ 鼠沙');
    if (data.oil) pills.push('💧 抹油');
    if (data.weight) pills.push(`⚖️ ${data.weight}g`);
    if (data.exercise) pills.push(`🏃 ${data.exercise}`);
    
    if (pills.length === 0) return null;

    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '12px' }}>
        {pills.map((p, idx) => (
          <span key={idx} style={{ 
             background: 'rgba(71, 91, 90, 0.05)', 
             border: '1px solid var(--surface-border)', 
             padding: '4px 10px', 
             borderRadius: '16px', 
             fontSize: '0.75rem', 
             color: 'var(--text-main)', 
             fontWeight: 500
          }}>
            {p}
          </span>
        ))}
      </div>
    );
  } catch (e) {
    return null;
  }
};

const ImageGallery = ({ rawUrl }) => {
  if (!rawUrl) return null;
  let urls = [];
  try {
     urls = JSON.parse(rawUrl);
     if (!Array.isArray(urls)) urls = [getDisplayImageUrl(rawUrl)]; 
     else urls = urls.map(u => getDisplayImageUrl(u));
  } catch(e) {
     urls = [getDisplayImageUrl(rawUrl)];
  }

  if (urls.length === 1) {
     return <img src={urls[0]} style={{ width: '100%', borderRadius: 16, maxHeight: 300, objectFit: 'cover' }} />;
  }
  
  return (
     <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '8px', borderRadius: 16, overflow: 'hidden' }}>
        {urls.map((u, i) => (
           <div key={i} style={{ aspectRatio: '1', width: '100%' }}>
             <img src={u} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '8px' }} />
           </div>
        ))}
     </div>
  );
};

const CommentsSection = ({ post, role, onAddComment }) => {
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  
  let comments = [];
  try { comments = JSON.parse(post.Comments || "[]"); } catch(e){}

  const handleSubmit = async (e) => {
     e.preventDefault();
     if (!text.trim()) return;
     setLoading(true);
     await onAddComment(post.ID, { role, text: text.trim() });
     setText('');
     setLoading(false);
  };

  return (
    <div style={{ marginTop: '16px', borderTop: '1px solid var(--surface-border)', paddingTop: '16px' }}>
      {comments.length > 0 && (
         <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '16px' }}>
            {comments.map((c, i) => (
               <div key={i} style={{ 
                  background: c.role === 'owner' ? '#f3f4f6' : 'rgba(82, 209, 220, 0.1)', 
                  padding: '10px 14px', 
                  borderRadius: '16px',
                  alignSelf: c.role === 'owner' ? 'flex-start' : 'flex-end',
                  maxWidth: '85%'
               }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 4 }}>
                     {c.role === 'owner' ? '🐹 飼主' : '🧑‍🍼 保母'} • {new Date(c.timestamp).toLocaleTimeString('zh-TW', {hour: '2-digit', minute:'2-digit'})}
                  </div>
                  <div style={{ fontSize: '0.9rem', color: 'var(--text-main)', wordBreak: 'break-word', whiteSpace: 'pre-wrap' }}>{c.text}</div>
               </div>
            ))}
         </div>
      )}
      <form onSubmit={handleSubmit} style={{ display: 'flex', gap: '8px' }}>
         <input 
           type="text" 
           placeholder="回覆留言..." 
           value={text} 
           onChange={(e) => setText(e.target.value)} 
           style={{ flex: 1, marginBottom: 0, padding: '10px 16px', background: '#ffffff', border: '1px solid rgba(0,0,0,0.1)' }} 
         />
         <button type="submit" disabled={loading} style={{ width: 'auto', borderRadius: '24px', padding: '0 16px' }}>
            {loading ? <div className="loader" style={{width: 16, height: 16, borderWidth: 2}}></div> : <Send size={16} />}
         </button>
      </form>
    </div>
  );
};

const StatusEditor = ({ enableStatus, setEnableStatus, statusData, setStatusData }) => {
  return (
    <div style={{ marginBottom: '12px' }}>
      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', marginBottom: enableStatus ? '12px' : '0' }}>
        <input 
           type="checkbox" 
           checked={enableStatus} 
           onChange={(e) => setEnableStatus(e.target.checked)} 
           style={{ width: 'auto', marginBottom: 0 }} 
        />
        <span style={{ fontSize: '0.9rem', color: 'var(--text-main)', fontWeight: 600 }}>📝 進行狀態更新 (日常項目)</span>
      </label>
      
      {enableStatus && (
        <div style={{ background: '#f7f7f5', padding: '16px', borderRadius: '16px', border: '1px solid var(--surface-border)', display: 'flex', flexDirection: 'column', gap: '16px', boxSizing: 'border-box', width: '100%' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontSize: '0.85rem', whiteSpace: 'nowrap' }}>
              <input type="checkbox" checked={statusData.feed} onChange={(e) => setStatusData({...statusData, feed: e.target.checked})} style={{ width: 'auto', marginBottom: 0 }} /> 餵食 🥣
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontSize: '0.85rem', whiteSpace: 'nowrap' }}>
              <input type="checkbox" checked={statusData.snack} onChange={(e) => setStatusData({...statusData, snack: e.target.checked})} style={{ width: 'auto', marginBottom: 0 }} /> 零食 🍪
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontSize: '0.85rem', whiteSpace: 'nowrap' }}>
              <input type="checkbox" checked={statusData.sand} onChange={(e) => setStatusData({...statusData, sand: e.target.checked})} style={{ width: 'auto', marginBottom: 0 }} /> 鼠沙 🏖️
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontSize: '0.85rem', whiteSpace: 'nowrap' }}>
              <input type="checkbox" checked={statusData.oil} onChange={(e) => setStatusData({...statusData, oil: e.target.checked})} style={{ width: 'auto', marginBottom: 0 }} /> 抹油 💧
            </label>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ width: '100%' }}>
               <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '4px' }}>體重 (單位克)</label>
               <input type="number" placeholder="例如: 50" value={statusData.weight} onChange={(e) => setStatusData({...statusData, weight: e.target.value})} style={{ width: '100%', boxSizing: 'border-box', marginBottom: 0, padding: '10px 12px', fontSize: '0.9rem', borderRadius: 12, border: '1px solid rgba(0,0,0,0.1)' }} />
            </div>
            <div style={{ width: '100%' }}>
               <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '4px' }}>運動量 (數字)</label>
               <input type="number" placeholder="例如: 30" value={statusData.exercise} onChange={(e) => setStatusData({...statusData, exercise: e.target.value})} style={{ width: '100%', boxSizing: 'border-box', marginBottom: 0, padding: '10px 12px', fontSize: '0.9rem', borderRadius: 12, border: '1px solid rgba(0,0,0,0.1)' }} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const OwnerView = () => {
  const [petId, setPetId] = useState('');
  const [activePet, setActivePet] = useState(null);
  const [updates, setUpdates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  
  const { notifications, unreadCount, markAllRead } = useOwnerNotifications(updates, activePet);

  useEffect(() => {
    const saved = localStorage.getItem('petTracker_petId');
    if (saved) {
      setActivePet(saved);
      fetchUpdates(saved);
    }
  }, []);

  const fetchUpdates = async (id) => {
    setLoading(true);
    const data = await api.getUpdates(id);
    setUpdates(data);
    setLoading(false);
  };

  const handleLogin = (e) => {
    e.preventDefault();
    if (!petId.trim()) return;
    const cleanId = petId.trim().toLowerCase();
    localStorage.setItem('petTracker_petId', cleanId);
    setActivePet(cleanId);
    fetchUpdates(cleanId);
  };

  const logout = () => {
    localStorage.removeItem('petTracker_petId');
    setActivePet(null);
    setUpdates([]);
    setPetId('');
  };

  const formatDate = (dateStr) => {
    const d = new Date(dateStr);
    return d.toLocaleString('zh-TW', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  const handleAddComment = async (postId, comment) => {
    try {
      await api.postComment(postId, comment);
      await fetchUpdates(activePet); // Refresh dynamically to show comments
    } catch(e) {
      alert("留言失敗");
    }
  };

  const handleLike = (post) => {
    const isLiked = !!post.Likes;
    // Optimistic UI UI update
    setUpdates(prev => prev.map(u => u.ID === post.ID ? { ...u, Likes: !isLiked } : u));
    api.toggleLike(post.ID, !isLiked);
  };

  if (!activePet) {
    return (
      <div className="screen-container" style={{ justifyContent: 'center' }}>
        <div className="glass-panel" style={{ textAlign: 'center', padding: '40px 24px' }}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '24px', fontSize: '72px' }}>
            🐹
          </div>
          <h1 style={{ textAlign: 'center' }}>找尋我的鼠寶</h1>
          <p style={{ marginBottom: '24px', textAlign: 'center' }}>輸入鼠寶專屬代碼來查看最新動態</p>
          <form onSubmit={handleLogin}>
            <input 
              type="text" 
              placeholder="例如: pipi_2023" 
              value={petId} 
              onChange={(e) => setPetId(e.target.value.toLowerCase())}
            />
            <button type="submit">
              <Search size={18} />
              搜尋動態
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="screen-container" style={{ paddingBottom: '90px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
        <div>
          <h1 style={{ marginBottom: 0 }}>{activePet} 的日常 🐹</h1>
          <p style={{ fontSize: '0.85rem' }}>最新狀態都在這裡</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
            <BellButton count={unreadCount} onClick={() => setNotifOpen(true)} />
            <button onClick={logout} className="secondary" style={{ width: 40, height: 40, padding: 0, borderRadius: '50%', background: '#f7f7f5' }}>
              <LogOut size={16} />
            </button>
        </div>
      </div>
      <NotificationsModal isOpen={notifOpen} onClose={() => setNotifOpen(false)} notifications={notifications} onMarkAllRead={markAllRead} />

      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '16px' }}>
         <button onClick={() => fetchUpdates(activePet)} className="secondary" style={{ width: 'auto', borderRadius: '99px', padding: '8px 16px' }} disabled={loading}>
            {loading ? <div className="loader" style={{width: 16, height: 16, borderWidth: 2}}></div> : <RefreshCw size={16} />} 
            {loading ? '更新中...' : '重新整理'}
         </button>
      </div>
      
      {loading && updates.length === 0 ? (
        <div className="empty-state">
           <div className="loader"></div>
           <p>正在尋找最新照片...</p>
        </div>
      ) : updates.length === 0 ? (
        <div className="glass-panel" style={{ textAlign: 'center' }}>
           <Clock size={48} color="var(--text-muted)" style={{ marginBottom: 16 }} />
           <h3>尚無動態紀錄</h3>
           <p>保母尚未新增任何動態，請稍後再回來查看哦！</p>
        </div>
      ) : (
        <div className="timeline">
          {updates.map((u, i) => (
            <div key={u.ID || i} className="glass-panel update-card">
              <div className="update-header">
                <span className="update-time"><Clock size={12} style={{display:'inline', marginRight: 4, verticalAlign: '-1px'}}/> {formatDate(u.Timestamp)}</span>
              </div>
              <StatusPills extraData={u.ExtraData} />
              
              <div style={{ marginBottom: u.Message ? 16 : 0 }}>
                 <ImageGallery rawUrl={u.ImageURL} />
              </div>

              {u.Message && (
                <p style={{ color: 'var(--text-main)', marginTop: 8 }}>{u.Message}</p>
              )}

              <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 12, marginBottom: 8 }}>
                <button 
                  onClick={() => handleLike(u)} 
                  style={{ display: 'flex', alignItems: 'center', width: 'auto', background: 'transparent', boxShadow: 'none', padding: '4px 8px', color: u.Likes ? '#ef4444' : 'var(--text-muted)' }}
                >
                  <Heart size={20} fill={u.Likes ? '#ef4444' : 'none'} color={u.Likes ? '#ef4444' : 'var(--text-muted)'} /> 
                  <span style={{marginLeft: 6, fontSize: '0.9rem', fontWeight: 600}}>{u.Likes ? '已按讚' : '喜歡'}</span>
                </button>
              </div>

              <CommentsSection post={u} role="owner" onAddComment={handleAddComment} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const AdminManageView = ({ allUpdates, loading, selectedDate, setSelectedDate, onDelete, onEdit, onAddComment }) => {
  const [currentMonth, setCurrentMonth] = useState(new Date());

  const daysInMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 0).getDate();
  const startDay = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), 1).getDay();

  const toDateString = (d) => {
    const offset = d.getTimezoneOffset() * 60000;
    return new Date(d.getTime() - offset).toISOString().split('T')[0];
  };

  const updateDates = new Set(allUpdates.filter(u => u.Timestamp).map(u => {
     return toDateString(new Date(u.Timestamp));
  }));

  const renderCalendarDays = () => {
    let days = [];
    for (let i = 0; i < startDay; i++) {
      days.push(<div key={`empty-${i}`} style={{ padding: '8px' }} />);
    }
    for (let i = 1; i <= daysInMonth; i++) {
       const dateObj = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), i);
       const dateStr = toDateString(dateObj);
       const hasUpdate = updateDates.has(dateStr);
       const isSelected = selectedDate === dateStr;
       
       days.push(
         <div 
           key={i} 
           onClick={() => setSelectedDate(dateStr)}
           style={{ 
             padding: '8px 4px', 
             textAlign: 'center', 
             cursor: 'pointer',
             borderRadius: '24px',
             background: isSelected ? 'var(--primary)' : (hasUpdate ? 'rgba(82, 209, 220, 0.15)' : 'transparent'),
             color: isSelected ? '#fff' : 'var(--text-main)',
             position: 'relative',
             transition: 'all 0.2s'
           }}
         >
           <div style={{ fontWeight: isSelected || hasUpdate ? 'bold' : 'normal', fontSize: '0.9rem' }}>{i}</div>
           {hasUpdate && !isSelected && <div style={{width: 4, height: 4, background: 'var(--primary)', borderRadius: '50%', margin: '2px auto 0 auto'}}></div>}
         </div>
       );
    }
    return days;
  };

  const filteredUpdates = selectedDate 
    ? allUpdates.filter(u => u.Timestamp && toDateString(new Date(u.Timestamp)) === selectedDate)
    : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', animation: 'fadeIn 0.3s ease' }}>
      <div className="glass-panel" style={{ padding: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
           <button onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1))} className="secondary" style={{width: 36, height: 36, padding: 0, borderRadius: '50%'}}><ChevronLeft size={18}/></button>
           <h3 style={{ margin: 0, color: 'var(--text-main)' }}>{currentMonth.getFullYear()}年 {currentMonth.getMonth() + 1}月</h3>
           <button onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1))} className="secondary" style={{width: 36, height: 36, padding: 0, borderRadius: '50%'}}><ChevronRight size={18}/></button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px', fontSize: '0.85rem', color: 'var(--text-muted)', textAlign: 'center', marginBottom: 8}}>
           <div>日</div><div>一</div><div>二</div><div>三</div><div>四</div><div>五</div><div>六</div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px' }}>
           {renderCalendarDays()}
        </div>
      </div>

      <div>
         <h4 style={{ marginBottom: 12 }}>{selectedDate ? `${selectedDate} 的動態` : '請點選日期查看動態 👇'}</h4>
         {loading ? <div className="loader" style={{margin: '0 auto'}}></div> : (
            filteredUpdates.length > 0 ? filteredUpdates.map(u => (
              <div key={u.ID} className="glass-panel update-card" style={{ marginBottom: 16, position: 'relative' }}>
                 <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 12 }}>
                    給鼠寶：<strong style={{color: 'var(--primary)', fontSize: '0.9rem'}}>{u.PetID}</strong> <br/>
                    時間：{new Date(u.Timestamp).toLocaleTimeString('zh-TW', {hour: '2-digit', minute: '2-digit'})}
                 </div>
                 
                 <div style={{ position: 'absolute', top: 12, right: 12, display: 'flex', gap: '8px' }}>
                   {u.Likes && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#ef4444', fontSize: '0.8rem', background: 'rgba(239, 68, 68, 0.1)', padding: '4px 10px', borderRadius: 99, marginRight: 8 }}>
                         <Heart size={14} fill="#ef4444" /> 主人覺得喜歡
                      </div>
                   )}
                   <button 
                     onClick={() => onEdit(u)} 
                     style={{ width: 36, height: 36, padding: 0, borderRadius: '50%', background: 'rgba(56, 189, 248, 0.1)', color: 'var(--primary)' }}
                   >
                     <Edit3 size={16} />
                   </button>
                   <button 
                     onClick={() => onDelete(u.ID)} 
                     style={{ width: 36, height: 36, padding: 0, borderRadius: '50%', background: 'rgba(239, 68, 68, 0.1)', color: 'var(--danger)' }}
                   >
                     <Trash2 size={16} />
                   </button>
                 </div>
                 
                 <StatusPills extraData={u.ExtraData} />
                 
                 <div style={{ marginBottom: u.Message ? 16 : 0 }}>
                    <ImageGallery rawUrl={u.ImageURL} />
                 </div>

                 {u.Message && <p style={{ fontSize: '0.9rem', color: 'var(--text-main)', marginTop: 8 }}>{u.Message}</p>}
                 
                 <CommentsSection post={u} role="admin" onAddComment={onAddComment} />
              </div>
            )) : (selectedDate && <div className="glass-panel" style={{textAlign:'center', padding: 20}}><p style={{color: 'var(--text-muted)', margin: 0}}>當天沒有發布動態</p></div>)
         )}
      </div>
    </div>
  );
};

const AdminPostOrEditForm = ({ allPets, initialData, onSubmit, onCancel, loading }) => {
  const isEdit = !!initialData;
  const [petId, setPetId] = useState(initialData?.PetID || '');
  const [message, setMessage] = useState(initialData?.Message || '');
  
  // Status state
  const hasExtra = !!initialData?.ExtraData;
  let defaultStatus = { feed: false, snack: false, sand: false, oil: false, weight: '', exercise: '' };
  try {
    if (hasExtra) defaultStatus = { ...defaultStatus, ...JSON.parse(initialData.ExtraData) };
  } catch(e) {}
  
  const [enableStatus, setEnableStatus] = useState(hasExtra);
  const [statusData, setStatusData] = useState(defaultStatus);

  // Multi-image state
  const [uploadingImages, setUploadingImages] = useState([]); // { preview, base64, name }
  const [clearImage, setClearImage] = useState(false); // Used in edit mode explicitly 

  // To show old images in edit mode if no new images are selected
  let existingUrls = [];
  try {
     if (initialData?.ImageURL) {
        let parsed = JSON.parse(initialData.ImageURL);
        existingUrls = Array.isArray(parsed) ? parsed : [initialData.ImageURL];
     }
  } catch(e) {
     if (initialData?.ImageURL) existingUrls = [initialData.ImageURL];
  }
  const [oldImages, setOldImages] = useState(existingUrls.map(u => getDisplayImageUrl(u)));

  const [petOptions, setPetOptions] = useState(allPets || []);

  useEffect(() => {
    setPetOptions(prev => {
      const combined = new Set([...prev, ...(allPets || [])]);
      return Array.from(combined);
    });
  }, [allPets]);

  const handleImageChange = (e) => {
    const files = Array.from(e.target.files);
    if (!files || files.length === 0) return;
    
    setClearImage(false);
    
    Promise.all(files.map(file => {
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => {
           resolve({
             preview: URL.createObjectURL(file),
             name: file.name,
             base64: reader.result.split(',')[1]
           });
        };
        reader.readAsDataURL(file);
      });
    })).then(results => {
       setUploadingImages(prev => [...prev, ...results]);
       setOldImages([]); // Selecting new images clears out the old retained ones in edit
    });
  };

  const clearAllImages = () => {
    setUploadingImages([]);
    setOldImages([]);
    setClearImage(true);
  };

  const removeUploadingImage = (index) => {
    setUploadingImages(prev => prev.filter((_, i) => i !== index));
    if (uploadingImages.length === 1 && oldImages.length === 0) setClearImage(true);
  }

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!petId) return alert('請填寫/選擇鼠寶代碼');
    if (!message && uploadingImages.length === 0 && oldImages.length === 0 && !enableStatus) return alert('請至少填寫文字、更新狀態或上傳照片');
    
    const payload = {
      petId,
      message,
      clearImage,
      images: uploadingImages.map(img => ({ base64: img.base64, name: img.name })),
      extraData: enableStatus ? JSON.stringify(statusData) : ""
    };
    if (isEdit) payload.id = initialData.ID;
    
    onSubmit(payload);
  };

  return (
    <form onSubmit={handleSubmit} className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '16px', animation: 'fadeIn 0.3s ease' }}>
      
      {isEdit && (
         <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <h3 style={{ margin: 0 }}>編輯動態</h3>
            <button type="button" onClick={onCancel} className="secondary" style={{ width: 'auto', padding: '6px', borderRadius: '50%' }}><X size={18} /></button>
         </div>
      )}

      <div>
        <label style={{ display: 'block', marginBottom: 8, fontSize: '0.9rem', color: 'var(--text-muted)' }}>鼠寶代碼</label>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <select 
            value={petId} 
            onChange={(e) => setPetId(e.target.value)}
            style={{ flex: 1, padding: '14px 20px', margin: 0, borderRadius: '24px', background: '#f7f7f5', border: '1px solid transparent', color: 'var(--text-main)', fontSize: '1rem', outline: 'none' }}
          >
            <option value="" disabled>請選取鼠寶...</option>
            {petOptions.map(p => <option key={p} value={p}>{p}</option>)}
          </select>
          <button type="button" onClick={() => {
            const newId = window.prompt("請輸入新的鼠寶代碼 (例如 pipi_2024)：");
            if (newId && newId.trim()) {
              const cleanId = newId.trim().toLowerCase();
              setPetOptions(prev => Array.from(new Set([...prev, cleanId])));
              setPetId(cleanId);
            }
          }} className="secondary" style={{ width: 48, height: 48, padding: 0, borderRadius: '50%', flexShrink: 0, alignSelf: 'center', background: '#f7f7f5', color: 'var(--text-main)', border: '1px solid rgba(0,0,0,0.05)' }} title="新增代碼">
            <Plus size={20} />
          </button>
        </div>
      </div>
      
      <div>
         <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <label style={{ fontSize: '0.9rem', color: 'var(--text-muted)', margin: 0 }}>照片上傳 (可多選)</label>
            {(uploadingImages.length > 0 || oldImages.length > 0) && (
               <button type="button" onClick={clearAllImages} className="secondary" style={{ width: 'auto', padding: '4px 12px', fontSize: '0.8rem' }}>全部清空</button>
            )}
         </div>
         
         {(uploadingImages.length > 0 || oldImages.length > 0) ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))', gap: '8px', padding: '16px', background: '#f7f7f5', borderRadius: '24px', border: '1px solid var(--surface-border)' }}>
               {/* 顯示舊照片 (編輯模式若不更換則保留) */}
               {oldImages.map((u, i) => (
                  <div key={`old-${i}`} style={{position: 'relative', aspectRatio: '1'}}>
                     <img src={u} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '12px', opacity: 0.8 }} />
                     <div style={{position:'absolute', top: 0, left: 0, right: 0, bottom: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '0.8rem', background: 'rgba(0,0,0,0.3)', borderRadius: 12, pointerEvents: 'none'}}>保留原圖</div>
                  </div>
               ))}
               {/* 顯示新選取的照片 */}
               {uploadingImages.map((img, i) => (
                  <div key={i} style={{position: 'relative', aspectRatio: '1'}}>
                     <img src={img.preview} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '12px' }} />
                     <button type="button" onClick={() => removeUploadingImage(i)} style={{position: 'absolute', top: 4, right: 4, width: 24, height: 24, padding: 0, background: 'rgba(0,0,0,0.5)', color: '#fff', borderRadius: '50%'}}><X size={14}/></button>
                  </div>
               ))}
               
               <label style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', border: '2px dashed rgba(0,0,0,0.1)', borderRadius: '12px', cursor: 'pointer', aspectRatio: '1' }}>
                  <input type="file" multiple accept="image/*" onChange={handleImageChange} style={{ display: 'none' }} />
                  <ImagePlus size={24} color="var(--primary)" />
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 4 }}>加入</span>
               </label>
            </div>
         ) : (
            <label style={{
               display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
               border: '2px dashed var(--surface-border)', borderRadius: '24px', padding: '32px 16px',
               cursor: 'pointer', background: '#f7f7f5', transition: 'all 0.2s'
            }}>
               <input type="file" multiple accept="image/*" onChange={handleImageChange} style={{ display: 'none' }} />
               <ImagePlus size={32} color="var(--primary)" style={{ marginBottom: 12 }} />
               <span style={{ color: 'var(--text-muted)' }}>點擊選擇多張或拍攝照片</span>
            </label>
         )}
      </div>

      <StatusEditor 
        enableStatus={enableStatus} 
        setEnableStatus={setEnableStatus} 
        statusData={statusData} 
        setStatusData={setStatusData} 
      />

      <div>
        <label style={{ display: 'block', marginBottom: 8, fontSize: '0.9rem', color: 'var(--text-muted)' }}>文字描述</label>
        <textarea 
          placeholder="寫些什麼..." 
          rows="3" 
          value={message} 
          onChange={(e) => setMessage(e.target.value)}
          style={{ marginBottom: 0, resize: 'none' }}
        ></textarea>
      </div>

      <div style={{ display: 'flex', gap: '12px', marginTop: 24 }}>
         {isEdit && (
           <button type="button" onClick={onCancel} className="secondary" disabled={loading} style={{ flex: 1, padding: '16px 0' }}>取消編輯</button>
         )}
         <button type="submit" disabled={loading} style={{ flex: 1, padding: '16px 0' }}>
           {loading ? <div className="loader"></div> : (isEdit ? <RefreshCw size={18} /> : <Send size={18} />)}
           {loading ? '處理中...' : (isEdit ? '儲存修改' : '送出動態')}
         </button>
      </div>
      <p style={{textAlign: 'center', fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 8}}>※ 如果包含多張圖片，送出可能會需要稍等幾秒鐘喔！</p>
    </form>
  );
};

const AdminView = () => {
  const [passcode, setPasscode] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [activeTab, setActiveTab] = useState('post'); // 'post' | 'manage' | 'edit'
  
  // Manage state
  const [allUpdates, setAllUpdates] = useState([]);
  const [selectedDate, setSelectedDate] = useState(null);
  const [manageLoading, setManageLoading] = useState(false);

  // Edit state
  const [editTarget, setEditTarget] = useState(null);

  // Notification state
  const [notifOpen, setNotifOpen] = useState(false);
  const { notifications, unreadCount, markAllRead } = useAdminNotifications(allUpdates);

  const handleLogin = (e) => {
    e.preventDefault();
    if (passcode === '2027') {
      setIsAuthenticated(true);
    } else {
      alert('密碼錯誤');
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      fetchManageUpdates();
    }
  }, [isAuthenticated]);

  const fetchManageUpdates = async () => {
    setManageLoading(true);
    const data = await api.getUpdates('');
    setAllUpdates(data);
    setManageLoading(false);
  };

  const handleCreate = async (payload) => {
    try {
      const res = await api.postUpdate(payload);
      if (res.status === 'success') {
        alert('✅ 動態發布成功！');
        fetchManageUpdates();
      } else {
        alert('發布失敗: ' + (res.message || '未知錯誤'));
      }
    } catch (err) {
      alert('發布時發生網路錯誤');
    }
  };

  const handleEdit = async (payload) => {
    try {
      const res = await api.editUpdate(payload);
      if (res.status === 'success') {
        alert('✅ 編輯成功！');
        fetchManageUpdates();
        setActiveTab('manage');
        setEditTarget(null);
      } else {
        alert('編輯失敗: ' + (res.message || '未知錯誤'));
      }
    } catch (err) {
      alert('編輯時發生網路錯誤');
    }
  };

  const handleComment = async (postId, comment) => {
    try {
      await api.postComment(postId, comment);
      await fetchManageUpdates(); // Refresh dynamically
    } catch(e) {
      alert("留言回覆失敗");
    }
  }

  const handleDelete = async (id) => {
    if (!id) return alert("這筆資料可能缺少 ID 屬性無法刪除，請確認您的 Google Sheet 第一欄為 ID。");
    if (!window.confirm('確定要刪除這筆動態嗎？刪除後無法恢復喔！')) return;
    setManageLoading(true);
    try {
      const res = await api.deleteUpdate(id);
      if(res.status === 'success') {
         fetchManageUpdates();
      } else {
         alert('刪除失敗');
      }
    } catch(e) {
      alert('刪除發生錯誤');
    }
    setManageLoading(false);
  };

  if (!isAuthenticated) {
    return (
      <div className="screen-container" style={{ justifyContent: 'center' }}>
        <div className="glass-panel" style={{ textAlign: 'center', padding: '40px 24px' }}>
          <div style={{ fontSize: '72px', marginBottom: '16px' }}>🧑‍🍼🐹</div>
          <h1 style={{ textAlign: 'center' }}>保母登入</h1>
          <form onSubmit={handleLogin}>
            <input 
              type="password" 
              placeholder="請輸入管理密碼" 
              value={passcode} 
              onChange={(e) => setPasscode(e.target.value)}
            />
            <button type="submit">
              進入管理介面
            </button>
          </form>
        </div>
      </div>
    );
  }

  const allPets = Array.from(new Set(allUpdates.map(u => u.PetID).filter(Boolean)));

  return (
    <div className="screen-container" style={{ paddingBottom: '90px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
         <h1 style={{ marginBottom: 0 }}>公托鼠鼠 保母室 🐹</h1>
         <BellButton count={unreadCount} onClick={() => setNotifOpen(true)} />
      </div>
      <NotificationsModal isOpen={notifOpen} onClose={() => setNotifOpen(false)} notifications={notifications} onMarkAllRead={markAllRead} />
      
      <div style={{ display: 'flex', gap: '12px', marginBottom: '24px', background: '#f7f7f5', border: '1px solid var(--surface-border)', padding: 6, borderRadius: 99 }}>
         <button 
           onClick={() => { setActiveTab('post'); setEditTarget(null); }} 
           className={activeTab === 'post' ? '' : 'secondary'} 
           style={{ flex: 1, padding: '10px 0', fontSize: '0.9rem', color: activeTab === 'post' ? '#fff' : 'var(--text-main)', background: activeTab === 'post' ? 'var(--primary)' : 'transparent', boxShadow: 'none' }}
         >
            ✨ 發布動態
         </button>
         <button 
           onClick={() => { setActiveTab('manage'); setEditTarget(null); }} 
           className={activeTab === 'manage' ? '' : 'secondary'} 
           style={{ flex: 1, padding: '10px 0', fontSize: '0.9rem', color: activeTab === 'manage' ? '#fff' : 'var(--text-main)', background: activeTab === 'manage' ? 'var(--primary)' : 'transparent', boxShadow: 'none' }}
         >
            📅 歷史管理
         </button>
      </div>

      {activeTab === 'manage' && (
        <AdminManageView 
           allUpdates={allUpdates} 
           loading={manageLoading} 
           selectedDate={selectedDate} 
           setSelectedDate={setSelectedDate}
           onDelete={handleDelete}
           onAddComment={handleComment}
           onEdit={(u) => {
              setEditTarget(u);
              setActiveTab('edit');
           }}
        />
      )}

      {activeTab === 'post' && (
        <>
          <p style={{ marginBottom: '24px' }}>紀錄鼠寶的最萌瞬間 ✨</p>
          <AdminPostOrEditForm 
             key="new-post"
             allPets={allPets} 
             onSubmit={async (payload) => {
               setManageLoading(true);
               await handleCreate(payload);
               setManageLoading(false);
             }} 
             loading={manageLoading} 
          />
        </>
      )}

      {activeTab === 'edit' && editTarget && (
        <>
          <p style={{ marginBottom: '24px' }}>編輯當前動態 ✏️</p>
          <AdminPostOrEditForm 
             key={editTarget.ID} 
             initialData={editTarget}
             allPets={allPets} 
             onSubmit={async (payload) => {
               setManageLoading(true);
               await handleEdit(payload);
               setManageLoading(false);
             }} 
             onCancel={() => {
               setActiveTab('manage');
               setEditTarget(null);
             }}
             loading={manageLoading} 
          />
        </>
      )}

    </div>
  );
};

const AppContent = () => {
  const navigate = useNavigate();
  
  // 當畫面「第一次完整加載（也就是重新整理）」時，強制回到首頁
  useEffect(() => {
    navigate('/', { replace: true });
  }, [navigate]);

  return (
    <>
      <Routes>
        <Route path="/" element={<OwnerView />} />
        <Route path="/admin" element={<AdminView />} />
      </Routes>
      <BottomNav />
    </>
  );
};

function App() {
  return (
    <HashRouter>
      <AppContent />
    </HashRouter>
  );
}

export default App;
