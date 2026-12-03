'use client'
import { useEffect, useRef, useState } from 'react'
import { useCallback } from 'react'

type Sample = { title: string; tag: string; duration: string; text: string; kind: 'voice' | 'music'; audio?: string }
type Group = { key: string; icon: string; title: string; desc: string; samples: Sample[] }

const voice = (title: string, tag: string, duration: string, text: string, audio?: string): Sample => ({ title, tag, duration, text, kind: 'voice', audio })
const music = (title: string, tag: string, duration: string, text: string): Sample => ({ title, tag, duration, text, kind: 'music' })
const groups: Group[] = [
  { key: 'welcome', icon: '✦', title: '預約到場歡迎', desc: '不分日間與夜間，預約到場時播放同一組歡迎語音', samples: [
    voice('親切迎賓', '自然', '00:18', '您好，歡迎來到大新店森林匹克球。您的預約已準備就緒，祝您今天運動愉快！'), voice('活力開場', '活力', '00:15', '嗨，歡迎入場！今天的好狀態，從現在開始，祝您有一段精彩又盡興的時光！'), voice('尊榮接待', '尊榮', '00:21', '親愛的貴賓，歡迎蒞臨。專屬場地已為您準備完成，祝您享受今天的運動時光。'), voice('輕鬆自然', '真人感', '00:17', '嗨，歡迎你來，場地已經準備好了，請放鬆心情，慢慢享受今天的匹克球。'), voice('球友問候', '社群感', '00:18', '歡迎來到大新店森林匹克球，球友們都準備好了，祝大家今天打出好球、玩得開心！'), voice('品牌溫度', '品牌', '00:20', '歡迎來到大新店森林匹克球，讓每一次揮拍，都成為值得記住的美好時光。'), voice('簡潔清楚', '簡短', '00:12', '歡迎蒞臨大新店森林匹克球，您的預約已準備完成，祝您運動愉快。'), voice('熱情相迎', '熱情', '00:19', '歡迎來到大新店森林匹克球！今天就從一個微笑和一場好球開始，祝您玩得盡興！'),
  ] },
  { key: 'party', icon: '◈', title: '活動派對電音', desc: '賽事、派對、品牌活動的高能量背景音樂', samples: [
    music('Neon Pulse', 'EDM', '03:42', '重拍四四拍｜128 BPM｜合成器主旋律｜適合開場與高潮段落'), music('Courtside Rush', 'Future bass', '04:08', '低頻推進｜140 BPM｜明亮銅管採樣｜適合團體活動與頒獎'), music('Golden Hour Mix', 'House', '05:12', '溫暖律動｜118 BPM｜輕盈人聲切片｜適合傍晚派對與社交'), music('Purple Spark', 'Electro', '03:36', '閃耀合成器｜124 BPM｜適合品牌活動與燈光秀'), music('Jump Together', 'Dance pop', '04:20', '明亮鼓組｜126 BPM｜適合群體互動與賽事中場'), music('Final Whistle', 'Stadium', '02:58', '大型場館鼓點｜132 BPM｜適合決賽、頒獎與壓軸'),
  ] },
  { key: 'warmup', icon: '∿', title: '進場暖場音樂', desc: '營業前、活動前與入場等待時的背景氛圍', samples: [
    music('晨光流動', 'Lo-fi', '08:00', '柔和鼓刷｜92 BPM｜木質鋼琴與環境聲｜營造放鬆、清爽的早晨感'), music('Clean Focus', 'Ambient', '06:24', '空間 Pad｜無鼓點｜極簡鋼琴｜適合專注、安靜且有質感的進場時段'), music('Good Energy', 'Pop', '07:18', '明亮吉他｜104 BPM｜輕快節奏｜適合週末與團體預約進場'), music('Soft Arrival', 'Chill', '09:10', '柔和電子琴｜88 BPM｜適合開館與早鳥時段'), music('Open Doors', 'Acoustic', '06:42', '木吉他與輕打擊｜96 BPM｜自然親切的入口氛圍'), music('Cloud Room', 'Downtempo', '10:00', '低飽和合成器｜82 BPM｜適合等待與休息區'),
  ] },
  { key: 'hourly', icon: '◷', title: '整點提醒', desc: '整點、活動節點或場地輪替時的短語音提示', samples: [voice('柔和提示', '語音', '00:10', '整點提醒：目前為場地使用時段，請留意您的預約時間與場地安排。'), voice('節奏提示', '語音＋音效', '00:12', '時間提示：距離下一個場次還有十分鐘，請提早整理裝備，謝謝您的配合。'), voice('活動主持感', '語音', '00:14', '各位來賓請注意，下一場活動即將開始，請依現場工作人員指引前往指定區域。'), voice('溫柔轉場', '真人感', '00:11', '提醒你，下一個時段即將開始，請預留一點時間整理與移動。'), voice('整點問候', '品牌', '00:09', '顧好整點問候，願你在這裡度過充滿能量的一小時。'), voice('十分鐘提醒', '清楚', '00:13', '溫馨提醒，距離目前場次結束還有十分鐘，謝謝你的配合。') ] },
  { key: 'closing', icon: '☾', title: '關場通知', desc: '營業結束前、最後場次結束與閉館時播放', samples: [voice('溫柔收尾', '標準', '00:17', '親愛的顧客，場館即將結束營業，請確認隨身物品並於十分鐘內離場。謝謝您的光臨。'), voice('清楚明確', '公告', '00:13', '閉館提醒：今日營業時間即將結束，請立即停止使用場地並至櫃台完成離場。'), voice('品牌式道別', '品牌', '00:20', '今天辛苦了，謝謝您把美好時光留在顧好。場館即將關閉，期待下次與您再見。'), voice('晚安道別', '真人感', '00:18', '謝謝你今天來到顧好，場館準備休息了，祝你回程平安，我們下次見。'), voice('最後場次', '清楚', '00:15', '最後場次提醒，請完成收拾並依照工作人員指引離場，謝謝。'), voice('快速閉館', '緊急', '00:11', '重要提醒，場館即將關閉，請立即攜帶個人物品前往出口。') ] },
  { key: 'anomaly', icon: '!', title: '異常佔場語音', desc: '超時未離場、未預約使用或設備異常時提醒', samples: [voice('友善提醒', '第一次提醒', '00:16', '溫馨提醒：系統偵測到目前場地使用時間已結束，請協助於五分鐘內完成離場，謝謝。'), voice('明確通知', '第二次提醒', '00:14', '場地使用提醒：此場地目前沒有有效預約，請立即停止使用並聯繫服務櫃台。'), voice('管理員介入', '升級處理', '00:18', '重要通知：場地使用狀態異常，工作人員將前往現場協助處理，請保持通道暢通。'), voice('柔和超時', '真人感', '00:17', '不好意思提醒一下，目前預約時間已經結束，麻煩你協助完成離場，謝謝。'), voice('無預約使用', '清楚', '00:15', '目前沒有找到這個場地的有效預約，請先聯繫櫃台確認，謝謝。'), voice('設備異常', '安全', '00:16', '設備狀態需要確認，請先停止使用並通知現場工作人員，我們會立即協助你。') ] },
]

export default function AmbiencePage() {
  const [theme, setTheme] = useState<'aurora' | 'studio' | 'arena'>('aurora')
  const [active, setActive] = useState('welcome')
  const [playing, setPlaying] = useState('')
  const [selected, setSelected] = useState<Record<string, string>>({ welcome: '親切迎賓' })
  useEffect(() => {
    try {
      const saved = localStorage.getItem('ambience-flow-v1')
      if (saved) {
        const choices: Record<string, string> = JSON.parse(saved)
        if (choices.music?.startsWith('第二階段派對電音 · ')) {
          delete choices.music
          localStorage.setItem('ambience-flow-v1', JSON.stringify(choices))
        }
        setSelected(choices)
      }
    } catch {}
  }, [])
  const timer = useRef<number | null>(null)
  const audio = useRef<AudioContext | null>(null)
  const stop = useCallback(() => { if (timer.current) window.clearTimeout(timer.current); timer.current = null; audio.current?.close(); audio.current = null; window.speechSynthesis?.cancel(); setPlaying('') }, [])
  useEffect(() => () => stop(), [stop])
  useEffect(() => {
    const handleAudioCard = (event: MouseEvent) => {
      const target = event.target as HTMLElement
      const button = target.closest('button')
      const card = target.closest('article')
      const audioFile = card?.textContent?.includes('親切迎賓') ? '/audio/welcome-kind.mp3' : card?.textContent?.includes('活力開場') ? '/audio/welcome-energy.mp3' : card?.textContent?.includes('尊榮接待') ? '/audio/welcome-vip.mp3' : card?.textContent?.includes('球友問候') ? '/audio/welcome-friends.mp3' : card?.textContent?.includes('品牌溫度') ? '/audio/welcome-brand.mp3' : card?.textContent?.includes('簡潔清楚') ? '/audio/welcome-clear.mp3' : card?.textContent?.includes('熱情相迎') ? '/audio/welcome-warm.mp3' : card?.textContent?.includes('輕鬆自然') ? '/audio/welcome-relaxed.mp3' : null
      const audioTitle = card?.textContent?.includes('親切迎賓') ? '親切迎賓' : card?.textContent?.includes('活力開場') ? '活力開場' : card?.textContent?.includes('尊榮接待') ? '尊榮接待' : card?.textContent?.includes('球友問候') ? '球友問候' : card?.textContent?.includes('品牌溫度') ? '品牌溫度' : card?.textContent?.includes('簡潔清楚') ? '簡潔清楚' : card?.textContent?.includes('熱情相迎') ? '熱情相迎' : card?.textContent?.includes('輕鬆自然') ? '輕鬆自然' : ''
      if (button?.textContent?.includes('試聽語音') && audioFile) {
        event.preventDefault()
        event.stopPropagation()
        stop()
        const audio = new Audio(audioFile)
        audio.onended = () => setPlaying('')
        audio.play().catch(() => setPlaying(''))
        setPlaying(audioTitle)
      }
    }
    document.addEventListener('click', handleAudioCard, true)
    return () => document.removeEventListener('click', handleAudioCard, true)
  }, [stop])
  const playMusic = (sample: Sample) => { stop(); setPlaying(sample.title); const ctx = new AudioContext(); audio.current = ctx; const gain = ctx.createGain(); gain.gain.value = .08; gain.connect(ctx.destination); const notes = [220, 277, 330, 440, 330, 277]; let i = 0; const tick = () => { const osc = ctx.createOscillator(); osc.type = 'sine'; osc.frequency.value = notes[i++ % notes.length]; osc.connect(gain); osc.start(); osc.stop(ctx.currentTime + .28); if (i < 18) timer.current = window.setTimeout(tick, 320); else timer.current = window.setTimeout(stop, 500) }; tick() }
  const preview = (sample: Sample) => { if (playing === sample.title) return stop(); if (sample.kind === 'music') return playMusic(sample); stop(); setPlaying(sample.title); const voices = window.speechSynthesis.getVoices(); const zh = voices.find((v) => /zh[-_]TW|Chinese|Taiwan/i.test(v.lang + ' ' + v.name)) || voices.find((v) => /^zh/i.test(v.lang)); const utterance = new SpeechSynthesisUtterance(sample.text); utterance.lang = 'zh-TW'; if (zh) utterance.voice = zh; utterance.rate = .86; utterance.pitch = 1.04; utterance.volume = .92; utterance.onend = () => setPlaying(''); window.speechSynthesis.speak(utterance) }


  function choose(slot: string, title: string) {
    const updated = { ...selected, [slot]: title }
    setSelected(updated)
    try { localStorage.setItem('ambience-flow-v1', JSON.stringify(updated)) } catch {}
  }

  return <main className={`ambience-shell theme-${theme}`}><div className="ambience-topbar"><div className="brand-mark"><span>◒</span><div><b>大新店森林匹克球</b><small>智慧場館控制台</small></div></div><div className="top-actions"><span className="status-dot" /> 本機試聽 <div className="avatar">H</div></div></div><section className="hero"><div className="eyebrow">AI 情境營造　/　VOICE & AMBIENCE</div><h1>語音廣播<span>與</span>音樂暖場</h1><p>讓每一次入場、活動與離場，都有自然、溫柔、恰到好處的聲音體驗。</p><div className="hero-actions"><button className="primary-btn" onClick={() => document.getElementById('sample-library')?.scrollIntoView({ behavior: 'smooth' })}>開始挑選范本　↘</button></div></section><section className="theme-picker"><div><div className="section-kicker">01　先選擇介面風格</div><h2>三種控制台樣式</h2></div><div className="theme-cards">{[['aurora','極光控制台','深色科技感，適合營運中控台'],['studio','暖白錄音室','溫暖留白，適合品牌與門市'],['arena','賽事能量場','高對比高能量，適合活動場館']].map((t) => <button key={t[0]} className={`theme-card ${theme === t[0] ? 'chosen' : ''}`} onClick={() => setTheme(t[0] as typeof theme)}><span className={`theme-preview ${t[0]}`}><i /><i /><i /></span><span><b>{t[1]}</b><small>{t[2]}</small></span>{theme === t[0] && <em>✓</em>}</button>)}</div></section>
    <section className="library" id="sample-library">
      <h2>三階段播放設定</h2>
      {[
        { slot: 'welcome', title: '1. 預約到場歡迎', keys: ['welcome'] },
        { slot: 'music', title: '2. 音樂排程', keys: ['party', 'warmup'] },
        { slot: 'hourly', title: '3. 整點提醒', keys: ['hourly'] },
        { slot: 'manual', title: '額外控制', keys: ['closing', 'anomaly'] },
      ].map(({ slot, title, keys }) => {
        const manual = slot === 'manual'
        const visible = keys.includes(active)
        const group = groups.find((item) => item.key === active) ?? groups[0]
        return <section key={slot} className="ambience-stage">
          <h3>{title}</h3>
          {!manual && <p>目前選用：{selected[slot] || '尚未選用'}</p>}
          <div className="category-tabs ambience-stage-buttons">
            {keys.map((key) => <button key={key} type="button" className={active === key ? 'active' : ''} aria-expanded={active === key} onClick={() => { stop(); setActive(active === key ? '' : key) }}>
              {groups.find((item) => item.key === key)?.title}
            </button>)}
          </div>
          {visible && <div className="sample-grid">{group.samples.map((sample, i) => <article className={`sample-card ${selected[slot] === sample.title ? 'selected' : ''}`} key={sample.title}><div className="sample-top"><span className="sample-icon">{group.icon}</span><span className="sample-index">0{i + 1}</span></div><div className="sample-title"><h3>{sample.title}</h3><span>{sample.tag}</span></div><p>{sample.text}</p><div className="sample-footer"><button className="play-btn" onClick={() => preview(sample)}>{playing === sample.title ? '❚❚ 停止' : sample.kind === 'music' ? '▶ 播放音樂' : '◉ 試聽語音'}</button><span>{sample.duration}</span>{!manual && <button className="choose-btn" onClick={() => choose(slot, sample.title)}>{selected[slot] === sample.title ? '已選用 ✓' : '選用'}</button>}</div></article>)}</div>}
        </section>
      })}
      <p>選擇會儲存在此瀏覽器。播放按鈕用於本機試聽。</p>
    </section>
  </main>
}
