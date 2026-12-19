import { useEffect, useRef, useState } from 'react'
import './App.css'

type Scene = {
  number: string
  title: string
  description: string
  duration: string
}

const generatedScenes: Scene[] = [
  { number: '01', title: 'المشهد الافتتاحي', description: 'لقطة واسعة هادئة تمهّد للسؤال الأساسي وتبرز مكان الحدث.', duration: '0:06' },
  { number: '02', title: 'السياق والتاريخ', description: 'عرض الحقائق والقصص المعروفة بدعم صور أرشيفية وتسلسل زمني.', duration: '0:12' },
  { number: '03', title: 'التفاصيل الإنسانية', description: 'لقطات قريبة وشهادات شخصية تجعل القصة أقرب للجمهور.', duration: '0:16' },
  { number: '04', title: 'الخاتمة', description: 'ربط المشاهد معًا وترك سؤال أخير يدفع المشاهد للتفكير.', duration: '0:08' },
]

function Icon({ name }: { name: 'spark' | 'upload' | 'play' | 'download' | 'settings' | 'plus' | 'grid' }) {
  const paths = {
    spark: <><path d="m12 3 1.7 4.3L18 9l-4.3 1.7L12 15l-1.7-4.3L6 9l4.3-1.7L12 3Z"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z"/></>,
    upload: <><path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M5 20h14"/></>,
    play: <path d="m9 7 8 5-8 5V7Z"/>,
    download: <><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></>,
    settings: <><circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1l2-1.5-2-3.4-2.4 1a7 7 0 0 0-1.7-1L14.4 3h-4.8l-.4 3.1a7 7 0 0 0-1.7 1l-2.4-1-2 3.4 2 1.5a7 7 0 0 0 0 2l-2 1.5 2 3.4 2.4-1a7 7 0 0 0 1.7 1l.4 3.1h4.8l.4-3.1a7 7 0 0 0 1.7-1l2.4 1 2-3.4-2-1.5c.1-.3.1-.7.1-1Z"/></>,
    plus: <><path d="M12 5v14"/><path d="M5 12h14"/></>,
    grid: <><rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/></>,
  }

  return <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}

const loadSavedProject = () => {
  try {
    const saved = localStorage.getItem('documentary-project')
    return saved ? JSON.parse(saved) as { prompt?: string; style?: string; ratio?: string; scenes?: Scene[] } : {}
  } catch {
    localStorage.removeItem('documentary-project')
    return {}
  }
}

function App() {
  const [savedProject] = useState(loadSavedProject)
  const [prompt, setPrompt] = useState(savedProject.prompt ?? 'ملف وثائقي قصير عن صناعة الفخار التقليدي في المغرب')
  const [style, setStyle] = useState(savedProject.style ?? 'وثائقي سينمائي')
  const [ratio, setRatio] = useState(savedProject.ratio ?? '16:9')
  const [isGenerating, setIsGenerating] = useState(false)
  const [scenes, setScenes] = useState<Scene[]>(savedProject.scenes ?? [])
  const [activeScene, setActiveScene] = useState(0)
  const [fileName, setFileName] = useState('')
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([])
  const [isExporting, setIsExporting] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  const sceneSearch = encodeURIComponent(`${prompt.trim()} ${scenes[activeScene]?.title ?? ''}`.trim())
  const mediaSources = [
    { name: 'ويكيميديا كومنز', url: `https://commons.wikimedia.org/w/index.php?search=${sceneSearch}&title=Special:MediaSearch&type=video` },
    { name: 'أرشيف الإنترنت', url: `https://archive.org/search?query=${sceneSearch}` },
    { name: 'بيكساباي فيديو', url: `https://pixabay.com/videos/search/${sceneSearch}/` },
  ]

  const generate = () => {
    setIsGenerating(true)
    window.setTimeout(() => {
      const subject = prompt.trim()
      setScenes(generatedScenes.map((scene, index) => ({
        ...scene,
        description: index === 0
          ? `تمهيد بصري افتتاحي يتناول: ${subject}`
          : index === 1
            ? `عرض السياق والخلفية حول الموضوع من مصادر موثقة ومفهومة للجمهور.`
            : index === 2
              ? `تفاصيل بشرية ولقطات قريبة توضّح أثر الموضوع وتجربة الناس.`
              : `خاتمة موجزة تربط الدليل بالسؤال وتترك للمتابع فكرة واضحة.`,
      })))
      setActiveScene(0)
      setIsGenerating(false)
      localStorage.setItem('documentary-project', JSON.stringify({ prompt: subject, style, ratio, scenes: generatedScenes }))
    }, 1100)
  }

  useEffect(() => {
    if (!scenes.length) return
    localStorage.setItem('documentary-project', JSON.stringify({ prompt, style, ratio, scenes }))
  }, [prompt, style, ratio, scenes])

  const playNarration = () => {
    if (!('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const scene = scenes[activeScene]
    const narration = new SpeechSynthesisUtterance(`${scene.title}. ${scene.description}`)
    narration.lang = 'ar'
    narration.rate = 0.92
    window.speechSynthesis.speak(narration)
  }

  const exportVideo = async () => {
    if (!scenes.length || isExporting) return
    setIsExporting(true)
    try {
      const form = new FormData()
      form.append('project', JSON.stringify({ prompt, style, ratio, scenes }))
      uploadedFiles.forEach((file) => form.append('media', file))
      const response = await fetch('/api/export', { method: 'POST', body: form })
      if (!response.ok) throw new Error(await response.text())
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'documentary-video.mp4'
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) {
      alert(error instanceof Error ? error.message : 'تعذر تصدير الفيديو')
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <div className="app-shell" dir="rtl">
      <aside className="sidebar">
        <button className="brand" aria-label="الصفحة الرئيسية"><span className="brand-mark"><span /></span><span>دستوريا</span></button>
        <nav className="main-nav" aria-label="التنقل الرئيسي">
          <button className="nav-item active"><Icon name="spark" /><span>إنشاء جديد</span></button>
          <button className="nav-item"><Icon name="grid" /><span>مشاريعي</span></button>
        </nav>
        <div className="sidebar-bottom">
          <button className="nav-item"><Icon name="settings" /><span>الإعدادات</span></button>
          <div className="user-card"><div className="avatar">ك</div><div><strong>كمال الباحث</strong><span>خطة البداية</span></div></div>
        </div>
      </aside>

      <main className="workspace">
        <header className="topbar">
          <div><span className="eyebrow">مشروع جديد</span><h1>أنشئ فيديوً وثائقيًا</h1></div>
          <button className="export-button" disabled={!scenes.length || isExporting} onClick={exportVideo}><Icon name="download" /> {isExporting ? 'يجري التصدير...' : 'تصدير الفيديو'}</button>
        </header>

        <div className="studio-grid">
          <section className="control-panel">
            <div className="section-heading"><span className="step">1</span><div><h2>المحتوى والسياق</h2><p>عرّف القصة التي تريد سردها</p></div></div>
            <label className="field-label" htmlFor="prompt">فكرة أو نص السرد</label>
            <textarea id="prompt" value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="اكتب موضوع الفيديو أو الصق نصًا جاهزًا..." />

            <div className="upload-box" onClick={() => fileInput.current?.click()}>
              <input ref={fileInput} type="file" accept="image/*,video/*" multiple onChange={(event) => {
                const files = Array.from(event.target.files ?? [])
                setUploadedFiles(files)
                setFileName(files.map((file) => file.name).join('، '))
              }} />
              <span className="upload-icon"><Icon name="upload" /></span>
              <div><strong>{fileName || 'أضف لقطاتك الحقيقية'}</strong><p>صور أو مقاطع MP4 حتى 100 ميغابايت</p></div>
              <button type="button" className="upload-action" aria-label="إضافة لقطات"><Icon name="plus" /></button>
            </div>

            <div className="section-heading compact"><span className="step">2</span><div><h2>أسلوب الإخراج</h2><p>حدد الشكل النهائي للفيديو</p></div></div>
            <label className="field-label">نمط السرد</label>
            <div className="style-options">
              {['وثائقي سينمائي', 'تحليلي هادئ', 'قصصي إنساني'].map((item) => (
                <button key={item} className={style === item ? 'selected' : ''} onClick={() => setStyle(item)}>
                  <span className={`style-thumb ${item === 'وثائقي سينمائي' ? 'cinema' : item === 'تحليلي هادئ' ? 'analysis' : 'human'}`} />
                  {item}
                </button>
              ))}
            </div>

            <div className="ratio-row">
              <div><label className="field-label">أبعاد الفيديو</label><div className="ratio-options">{['16:9', '9:16', '1:1'].map((item) => <button key={item} className={ratio === item ? 'selected' : ''} onClick={() => setRatio(item)}>{item}</button>)}</div></div>
              <div><label className="field-label">اللغة</label><button className="language-button">العربية <span>⌄</span></button></div>
            </div>

            <button className="generate-button" onClick={generate} disabled={!prompt.trim() || isGenerating}><Icon name="spark" />{isGenerating ? 'يجري إعداد السيناريو...' : 'توليد الفيلم'}</button>
          </section>

          <section className="preview-panel">
            <div className="preview-toolbar">
              <div><span className="status-dot" /> معاينة المشروع</div>
              <div className="source-actions">
                {scenes.length ? mediaSources.map((source) => (
                  <a key={source.name} href={source.url} target="_blank" rel="noreferrer">{source.name}</a>
                )) : null}
                <button className="hd-button">HD</button>
              </div>
            </div>
            <div className="preview-stage">
              {scenes.length ? (
                <div className={`scene-preview scene-${activeScene}`}>
                  <div className="grain" />
                  <div className="preview-copy"><span>فيلم وثائقي</span><h3>{scenes[activeScene].title}</h3><p>{scenes[activeScene].description}</p></div>
                  <button className="play-button" aria-label="تشغيل التعليق الصوتي" onClick={playNarration}><Icon name="play" /></button>
                  <div className="progress-line"><span /></div>
                </div>
              ) : (
                <div className="empty-preview"><div className="empty-frame"><Icon name="spark" /></div><h3>الفيلم جاهز للتكوين</h3><p>أدخل فكرتك وحدد الأسلوب، وسنصنع لك المسودة الأولى.</p></div>
              )}
            </div>
            <div className="timeline">
              <div className="timeline-heading"><span>المشاهد</span><button><Icon name="plus" /> إضافة مشهد</button></div>
              {scenes.length ? (
                <div className="scene-list">{scenes.map((scene, index) => <button key={scene.number} className={`scene-card ${activeScene === index ? 'active' : ''}`} onClick={() => setActiveScene(index)}><span className={`scene-thumb thumb-${index}`}><i>{scene.number}</i></span><span className="scene-info"><strong>{scene.title}</strong><small>{scene.duration}</small></span></button>)}</div>
              ) : <div className="timeline-empty"><div /><div /><div /></div>}
            </div>
          </section>
        </div>
      </main>
    </div>
  )
}

export default App
