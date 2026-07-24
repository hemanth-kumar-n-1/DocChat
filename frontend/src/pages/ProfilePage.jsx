import { useState } from 'react'
import { Camera, Save, Lock, Shield, LogOut } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from '../hooks/useAuth'
import { useNavigate } from 'react-router-dom'
import { soundSuccess, soundError, soundClick } from '../hooks/useSounds'

const ROLE_COLORS = {
  student: { bg:'rgba(59,130,246,0.15)', text:'#60a5fa', border:'rgba(59,130,246,0.3)' },
  teacher: { bg:'rgba(20,184,166,0.15)', text:'#2dd4bf', border:'rgba(20,184,166,0.3)' },
  admin:   { bg:'rgba(249,115,22,0.15)', text:'#fb923c', border:'rgba(249,115,22,0.3)' },
}

export default function ProfilePage() {
  const { user, updateProfile, changePassword, logout } = useAuth()
  const navigate = useNavigate()

  const [fullName,   setFullName]   = useState(user?.full_name   || '')
  const [username,   setUsername]   = useState(user?.username    || '')
  const [bio,        setBio]        = useState(user?.bio         || '')
  const [avatarUrl,  setAvatarUrl]  = useState(user?.avatar_url  || '')
  const [curPw,      setCurPw]      = useState('')
  const [newPw,      setNewPw]      = useState('')
  const [saving,     setSaving]     = useState(false)
  const [changingPw, setChangingPw] = useState(false)

  const rc = ROLE_COLORS[user?.role] || ROLE_COLORS.student
  const initial = (user?.full_name?.[0] || user?.username?.[0] || 'U').toUpperCase()

  const handleSave = async () => {
    setSaving(true)
    try {
      await updateProfile({ full_name: fullName, username, bio, avatar_url: avatarUrl })
      soundSuccess()
      toast.success('Profile updated!')
    } catch (err) {
      soundError()
      toast.error(err?.response?.data?.detail || 'Update failed.')
    } finally { setSaving(false) }
  }

  const handleChangePw = async () => {
    if (!curPw || !newPw) { toast.error('Fill both password fields.'); return }
    setChangingPw(true)
    try {
      await changePassword(curPw, newPw)
      soundSuccess()
      toast.success('Password changed!')
      setCurPw(''); setNewPw('')
    } catch (err) {
      soundError()
      toast.error(err?.response?.data?.detail || 'Failed.')
    } finally { setChangingPw(false) }
  }

  return (
    <div className="max-w-2xl mx-auto p-6 space-y-6">
      <h1 className="text-2xl font-bold grad">Profile</h1>

      {/* Avatar + info */}
      <div className="glass rounded-2xl p-6 border border-[var(--border)] flex items-center gap-6">
        <div className="relative">
          {avatarUrl
            ? <img src={avatarUrl} alt="avatar" className="w-20 h-20 rounded-2xl object-cover" />
            : <div className="w-20 h-20 rounded-2xl btn-accent flex items-center justify-center text-3xl font-bold text-white">{initial}</div>
          }
          <button className="absolute -bottom-1 -right-1 w-7 h-7 rounded-lg glass border border-[var(--border2)] flex items-center justify-center"
                  style={{color:'var(--accent2)'}}>
            <Camera size={13}/>
          </button>
        </div>
        <div>
          <h2 className="text-xl font-bold" style={{color:'var(--text)'}}>{user?.full_name || user?.username}</h2>
          <p className="text-sm" style={{color:'var(--text2)'}}>{user?.email}</p>
          <div className="flex items-center gap-2 mt-2">
            <span className="text-xs px-2 py-0.5 rounded-full capitalize font-medium"
              style={{background:rc.bg, color:rc.text, border:`1px solid ${rc.border}`}}>
              {user?.role}
            </span>
            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${user?.is_verified
              ? 'bg-green-500/10 text-green-400 border border-green-500/20'
              : 'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20'}`}>
              {user?.is_verified ? '✓ Verified' : '⚠ Unverified'}
            </span>
          </div>
        </div>
      </div>

      {/* Edit profile */}
      <div className="glass rounded-2xl p-6 border border-[var(--border)] space-y-4">
        <h3 className="font-bold" style={{color:'var(--text)'}}>Edit Profile</h3>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-medium block mb-1.5" style={{color:'var(--text2)'}}>Full Name</label>
            <input value={fullName} onChange={e=>setFullName(e.target.value)}
              className="inp w-full rounded-xl px-3 py-2.5 text-sm" placeholder="Full name" />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1.5" style={{color:'var(--text2)'}}>Username</label>
            <input value={username} onChange={e=>setUsername(e.target.value)}
              className="inp w-full rounded-xl px-3 py-2.5 text-sm" placeholder="username" />
          </div>
        </div>
        <div>
          <label className="text-xs font-medium block mb-1.5" style={{color:'var(--text2)'}}>Avatar URL</label>
          <input value={avatarUrl} onChange={e=>setAvatarUrl(e.target.value)}
            className="inp w-full rounded-xl px-3 py-2.5 text-sm" placeholder="https://..." />
        </div>
        <div>
          <label className="text-xs font-medium block mb-1.5" style={{color:'var(--text2)'}}>Bio</label>
          <textarea value={bio} onChange={e=>setBio(e.target.value)} rows={3}
            className="inp w-full rounded-xl px-3 py-2.5 text-sm resize-none" placeholder="Tell us about yourself…" />
        </div>
        <button onClick={handleSave} disabled={saving}
          className="btn-accent px-5 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-2">
          <Save size={14}/> {saving ? 'Saving…' : 'Save Changes'}
        </button>
      </div>

      {/* Change password */}
      <div className="glass rounded-2xl p-6 border border-[var(--border)] space-y-4">
        <h3 className="font-bold flex items-center gap-2" style={{color:'var(--text)'}}>
          <Lock size={15} style={{color:'var(--accent2)'}}/> Change Password
        </h3>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-medium block mb-1.5" style={{color:'var(--text2)'}}>Current Password</label>
            <input type="password" value={curPw} onChange={e=>setCurPw(e.target.value)}
              className="inp w-full rounded-xl px-3 py-2.5 text-sm" placeholder="••••••••" />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1.5" style={{color:'var(--text2)'}}>New Password</label>
            <input type="password" value={newPw} onChange={e=>setNewPw(e.target.value)}
              className="inp w-full rounded-xl px-3 py-2.5 text-sm" placeholder="Min 8 chars" />
          </div>
        </div>
        <button onClick={handleChangePw} disabled={changingPw}
          className="btn-accent px-5 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-2">
          <Shield size={14}/> {changingPw ? 'Changing…' : 'Change Password'}
        </button>
      </div>

      {/* Sign out */}
      <button onClick={() => { soundClick(); logout(); navigate('/auth') }}
        className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-red-400 text-sm font-medium
                   border border-red-500/20 hover:bg-red-500/10 transition-all">
        <LogOut size={14}/> Sign Out
      </button>
    </div>
  )
}
