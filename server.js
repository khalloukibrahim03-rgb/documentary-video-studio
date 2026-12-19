import express from 'express'
import multer from 'multer'
import sharp from 'sharp'
import { execFile, spawn } from 'node:child_process'
import { mkdtemp, rm, writeFile, stat, mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const app = express()
const uploadDirectory = path.join(tmpdir(), 'documentary-uploads')
await mkdir(uploadDirectory, { recursive: true })
const upload = multer({ dest: uploadDirectory, limits: { fileSize: 100 * 1024 * 1024, files: 12 } })
app.use(express.json({ limit: '2mb' }))

const run = (command, args) => new Promise((resolve, reject) => {
  execFile(command, args, { maxBuffer: 20 * 1024 * 1024 }, (error, stdout, stderr) => {
    if (error) reject(new Error(stderr || error.message))
    else resolve(stdout)
  })
})

const escapeXml = (value) => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')

const ratioSize = (ratio) => {
  if (ratio === '9:16') return { width: 720, height: 1280 }
  if (ratio === '1:1') return { width: 1080, height: 1080 }
  return { width: 1280, height: 720 }
}

const durationSeconds = (value) => {
  const parts = String(value).split(':').map(Number)
  if (parts.length === 2) return (parts[0] * 60 + parts[1]) || 6
  return Number(value) || 6
}

const generateTts = (text, output) => new Promise((resolve, reject) => {
  const voice = spawn('espeak-ng', ['-v', 'ar', '-s', '145', '-w', output])
  voice.stdin.end(text)
  let stderr = ''
  voice.stderr.on('data', (chunk) => { stderr += chunk })
  voice.on('error', reject)
  voice.on('close', (code) => code === 0 ? resolve() : reject(new Error(stderr || `espeak exited ${code}`)))
})

app.post('/api/export', upload.array('media', 12), async (request, response) => {
  let workdir
  try {
    const project = JSON.parse(request.body.project || '{}')
    const scenes = Array.isArray(project.scenes) ? project.scenes : []
    if (!scenes.length) return response.status(400).send('لا توجد مشاهد للتصدير')

    workdir = await mkdtemp(path.join(tmpdir(), 'documentary-export-'))
    const { width, height } = ratioSize(project.ratio)
    const segmentFiles = []
    const uploadedMedia = request.files ?? []

    for (let index = 0; index < scenes.length; index += 1) {
      const scene = scenes[index]
      const pngPath = path.join(workdir, `scene-${index}.png`)
      let frame

      const media = uploadedMedia[index % uploadedMedia.length]
      if (media) {
        if (media.mimetype?.startsWith('video/')) {
          const framePath = path.join(workdir, `frame-${index}.jpg`)
          await run('ffmpeg', ['-y', '-i', media.path, '-frames:v', '1', '-q:v', '2', framePath])
          frame = await sharp(framePath).resize(width, height, { fit: 'cover' }).jpeg({ quality: 88 }).toBuffer()
        } else {
          frame = await sharp(media.path).resize(width, height, { fit: 'cover' }).jpeg({ quality: 88 }).toBuffer()
        }
      } else {
        const palettes = [
          ['#737c62', '#2f352b', '#c8b47f'],
          ['#a79a78', '#505744', '#d4c6a0'],
          ['#7d674c', '#373e32', '#bea675'],
          ['#3e4638', '#22261f', '#b2aa7e'],
        ]
        const [light, dark, accent] = palettes[index % palettes.length]
        frame = await sharp({
          create: { width, height, channels: 3, background: { r: parseInt(dark.slice(1, 3), 16), g: parseInt(dark.slice(3, 5), 16), b: parseInt(dark.slice(5, 7), 16) } },
        }).png().toBuffer()
        const motif = `
          <svg width="${width}" height="${height}">
            <rect width="${width}" height="${height}" fill="url(#g)"/>
            <defs><linearGradient id="g" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="${light}"/><stop offset=".62" stop-color="${dark}"/><stop offset="1" stop-color="${accent}"/></linearGradient></defs>
            <circle cx="${Math.round(width * .72)}" cy="${Math.round(height * .28)}" r="${Math.round(width * .16)}" fill="${accent}" opacity=".28"/>
            <path d="M0 ${Math.round(height * .72)} C${Math.round(width * .25)} ${Math.round(height * .58)}, ${Math.round(width * .58)} ${Math.round(height * .88)}, ${width} ${Math.round(height * .62)} L${width} ${height} L0 ${height} Z" fill="${dark}" opacity=".78"/>
          </svg>`
        frame = await sharp(Buffer.from(motif)).png().toBuffer()
      }

      const title = escapeXml(scene.title)
      const description = escapeXml(scene.description)
      const copyWidth = ratioSize(project.ratio).width > 900 ? 720 : 520
      const overlay = Buffer.from(`
        <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg" direction="rtl">
          <defs>
            <linearGradient id="shade" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".08"/><stop offset=".58" stop-color="#000" stop-opacity=".15"/><stop offset="1" stop-color="#000" stop-opacity=".82"/></linearGradient>
          </defs>
          <rect width="${width}" height="${height}" fill="url(#shade)"/>
          <g font-family="DejaVu Sans" fill="#fff" direction="rtl" text-anchor="end">
            <text x="${width - 54}" y="${height - 150}" font-size="${width > 900 ? 22 : 18}" opacity=".72" letter-spacing="2">فيلم وثائقي</text>
            <text x="${width - 54}" y="${height - 108}" font-size="${width > 900 ? 42 : 32}" font-weight="700">${title}</text>
            <foreignObject x="${width - copyWidth - 54}" y="${height - 92}" width="${copyWidth}" height="72">
              <div xmlns="http://www.w3.org/1999/xhtml" style="color:white;font-family:DejaVu Sans;font-size:${width > 900 ? 18 : 15}px;line-height:1.6;text-align:right;direction:rtl">${description}</div>
            </foreignObject>
          </g>
        </svg>`)

      await sharp(frame).composite([{ input: overlay }]).png().toFile(pngPath)
      const duration = durationSeconds(scene.duration)
      const segmentPath = path.join(workdir, `segment-${index}.mp4`)
      await run('ffmpeg', [
        '-y', '-loop', '1', '-i', pngPath, '-t', String(duration),
        '-vf', `scale=${width}:${height},zoompan=z='min(zoom+0.0008,1.08)':d=1:s=${width}x${height}:fps=24`,
        '-r', '24', '-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'stillimage',
        '-pix_fmt', 'yuv420p', '-an', segmentPath,
      ])
      segmentFiles.push(segmentPath)
    }

    const concatPath = path.join(workdir, 'segments.txt')
    await writeFile(concatPath, segmentFiles.map((file) => `file '${file}'`).join('\n'))
    const silentVideo = path.join(workdir, 'video.mp4')
    await run('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', concatPath, '-c', 'copy', silentVideo])

    const narration = scenes.map((scene) => `${scene.title}. ${scene.description}`).join('. ')
    const narrationPath = path.join(workdir, 'narration.wav')
    await generateTts(narration, narrationPath)

    const output = path.join(workdir, 'documentary-video.mp4')
    await run('ffmpeg', [
      '-y', '-i', silentVideo, '-i', narrationPath,
      '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy',
      '-c:a', 'aac', '-b:a', '192k', output,
    ])

    await stat(output)
    response.download(output, 'documentary-video.mp4', (error) => {
      if (error) console.error(error)
      if (existsSync(workdir)) setTimeout(() => rm(workdir, { recursive: true, force: true }).catch(() => {}), 5000)
    })
  } catch (error) {
    if (workdir) await rm(workdir, { recursive: true, force: true }).catch(() => {})
    console.error(error)
    response.status(500).send(error instanceof Error ? error.message : 'تعذر تصدير الفيديو')
  }
})

const distDir = path.join(__dirname, 'dist')
if (!process.argv.includes('--dev')) {
  app.use(express.static(distDir))
  app.use((_request, response) => response.sendFile(path.join(distDir, 'index.html')))
}

const port = process.env.PORT || 3000
app.listen(port, () => {
  console.log(`Documentary studio server listening on http://127.0.0.1:${port}`)
  if (process.argv.includes('--dev')) {
    const vite = spawn(process.execPath, [path.join(__dirname, 'node_modules/vite/bin/vite.js'), '--host', '0.0.0.0'], {
      stdio: 'inherit',
      env: { ...process.env, FORCE_COLOR: '1' },
    })
    vite.on('exit', (code) => process.exitCode = code ?? 0)
  }
})
