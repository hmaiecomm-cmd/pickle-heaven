'use client'
import { useState } from 'react'

const scenes = [
  ['一般營運', '明亮均衡的日常營運模式', '白光 78%', 'Lo-fi／低音量', '無', '營業中看板'],
  ['夜光球場', '沉浸式藍紫夜間球場', '藍紫 92%', 'Ambient／中音量', '晚間歡迎', '夜光賽事資訊'],
  ['霹靂球主題', '高對比電光與節奏感', '電光 100%', 'Electro／高音量', '活動開場', '比分與倒數'],
  ['派對模式', '彩色燈束與舞池節拍', '彩色 100%', 'EDM／高音量', '派對開場', '派對標語'],
  ['專注訓練', '降低干擾、提升專注', '暖白 65%', 'Chill／低音量', '整點提醒', '訓練提示'],
  ['關場模式', '柔和降光與離場引導', '暖橘 35%', '晚安音樂', '關場通知', '閉館提醒'],
]

export default function LightingPage() {
  const [version, setVersion] = useState('aurora')
  const [selected, setSelected] = useState(0)
  const [enabled, setEnabled] = useState(true)
  const scene = scenes[selected]
  return <main className={`scene-page scene-${version}`}>
    <header className="scene-header"><div><div className="scene-kicker">AI 情境營造　/　SCENE & LIGHTING</div><h1>場景與燈光模式</h1><p>一次配置，讓燈光、音樂、廣播與 LED 自動協同運作。</p></div><button className={`scene-toggle ${enabled ? 'on' : ''}`} onClick={() => setEnabled(!enabled)}><i />聯動系統 {enabled ? '已啟用' : '已停用'}</button></header>
    <section className="version-section"><div className="scene-label">01　選擇控制台版本</div><h2>三種操作風格</h2><div className="version-grid">{[['aurora','極光中控','深色科技、即時狀態'],['studio','暖白工作室','清楚留白、適合日常'],['arena','賽事能量','高對比、活動優先']].map(v => <button className={`version-card ${version === v[0] ? 'active' : ''}`} onClick={() => setVersion(v[0])} key={v[0]}><span className={`version-art art-${v[0]}`}><b /><b /><b /></span><span><strong>{v[1]}</strong><small>{v[2]}</small></span>{version === v[0] && <em>✓</em>}</button>)}</div></section>
    <section className="scene-library"><div className="scene-label">02　場景配置庫</div><div className="section-row"><div><h2>挑選你的場館氛圍</h2><p>每個場景都包含四個聯動模組，不需要重新編寫控制程式。</p></div><span className="scene-count">{scenes.length} 組可用場景</span></div><div className="scene-grid">{scenes.map((s, i) => <button className={`scene-card ${selected === i ? 'selected' : ''}`} onClick={() => setSelected(i)} key={s[0]}><span className={`scene-thumb thumb-${i}`}><i /><i /><i /></span><span className="scene-card-copy"><strong>{s[0]}</strong><small>{s[1]}</small><span className="chips"><b>燈光 {s[2]}</b><b>音樂 {s[3]}</b></span></span><em>{selected === i ? '已選用 ✓' : '選擇'}</em></button>)}</div></section>
    <section className="link-preview"><div><div className="scene-label">03　聯動預覽</div><h2>{scene[0]} <span>· 即時配置</span></h2><p>{scene[1]}。啟用後，四個模組會依照同一個場景 ID 同步切換。</p></div><div className="module-flow"><div><b>◉</b><strong>燈光</strong><small>{scene[2]}</small></div><i>＋</i><div><b>♫</b><strong>音樂</strong><small>{scene[3]}</small></div><i>＋</i><div><b>◷</b><strong>廣播</strong><small>{scene[4]}</small></div><i>＋</i><div><b>▣</b><strong>LED</strong><small>{scene[5]}</small></div><i>→</i><div className="sync-result"><b>↯</b><strong>同步執行</strong><small>Scene ID #{String(selected + 1).padStart(2, '0')}</small></div></div></section>
    <footer className="scene-footer"><span>目前選擇：<b>{scene[0]}</b></span><button className="scene-save">儲存場景配置　→</button></footer>
  </main>
}
