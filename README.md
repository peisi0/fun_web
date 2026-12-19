# 🚀 Fun Web Projects

A curated collection of interactive web experiments and demos built with **vanilla HTML, CSS, and JavaScript**. No frameworks, no build tools—just pure web technologies showcasing creative UI/UX patterns and interactive experiences.

---

## 🎯 Live Demos

### [**🌐 View All Projects →**](https://peisi0.github.io/fun_web/)

---

## 📱 Projects Overview

### 1. **OurChat** - WeChat Clone
**Path:** `/ourchat`

A pixel-perfect recreation of WeChat's mobile interface with dark mode support and AI chatbot integration.

**Features:**
- 🌙 Native dark theme design
- 🤖 Rule-based AI chatbot with context memory
- 📱 Mobile-first, touch-optimized interface
- 🔄 Smooth tab switching (SPA feel)
- 🔍 Real-time search functionality
- 📦 PWA support for installation

**Tech Stack:** HTML5, CSS3 (Flexbox), Vanilla JS

[**Launch Demo →**](https://peisi0.github.io/fun_web/ourchat/) | [**Read Docs →**](https://peisi0.github.io/fun_web/ourchat/README.md)

---

### 2. **Neon Thermometer** - Interactive Temperature Display
**Path:** `/thermometer`

A stunning interactive thermometer with neon glow effects and real-time visual feedback.

**Features:**
- 🌡️ Temperature range: -30°C to 50°C
- 🎨 Dynamic color transitions (blue → red)
- ✨ Animated bubble effects
- 📏 Dual scale display (Celsius/Fahrenheit)
- 🖱️ Drag-to-adjust interaction
- 💡 Ambient lighting effects

**Tech Stack:** CSS Variables, CSS Animations, Canvas API

[**Launch Demo →**](https://peisi0.github.io/fun_web/thermometer/)

---

### 3. **Smart App Banner** - Multi-App Deep Linking
**Path:** `/tt`

iOS-style smart app banners with deep linking capabilities for multiple applications.

**Features:**
- 📲 Deep link to native apps (WeChat, GitHub, Roblox, WhatsApp)
- 🔗 Smart fallback to App Store if app not installed
- 🎛️ Dynamic banner switching
- 📱 iOS-native UI design
- ⚡ Fast, lightweight implementation

**Tech Stack:** HTML5, CSS3, Vanilla JS (URL Schemes)

[**Launch Demo →**](https://peisi0.github.io/fun_web/tt/)

---

### 4. **Chemistry Quiz** - Gamified Learning
**Path:** `/web`

A Duolingo-style chemistry learning game focused on mastering chemical ions and formulas.

**Features:**
- 🧪 Interactive ion formula challenges
- 📊 Progress tracking and scoring
- ✅ Instant feedback on answers
- 📐 Mathematical formula rendering (KaTeX)
- 🎮 Gamification elements
- 📱 Mobile-responsive design

**Tech Stack:** HTML5, CSS3, KaTeX Library, Vanilla JS

[**Launch Demo →**](https://peisi0.github.io/fun_web/web/)

---

### 5. **Xiangqi Master** - Chinese Chess
**Path:** `/c_chess`

A dark-mode Chinese chess game with move validation and polished board rendering.

**Features:**
- ♟️ Complete Xiangqi board and pieces
- ✅ Rule-aware move validation
- 🌙 Dark theme interface
- 📱 Desktop and mobile-friendly layout

**Tech Stack:** HTML5, CSS3, Vanilla JS

[**Launch Demo →**](https://peisi0.github.io/fun_web/c_chess/)

---

### 6. **Historical Timeline** - Domestic & Foreign Affairs
**Path:** `/chist`

An interactive timeline with category filters for exploring historical events.

**Features:**
- 🕰️ Timeline card layout
- 🔎 Category-based filtering
- 🎯 Clean visual grouping of events
- 📚 Content-focused presentation

**Tech Stack:** HTML5, CSS3, Vanilla JS

[**Launch Demo →**](https://peisi0.github.io/fun_web/chist/)

---

### 7. **Healthy Habits Slides** - Lifestyle Presentation
**Path:** `/eng`

A full-screen educational slide deck explaining healthy habits and healthy lifestyle concepts.

**Features:**
- 📘 Multi-slide educational content
- ⌨️ Keyboard-friendly navigation
- ✨ Smooth transitions and modern styling
- 📱 Responsive full-screen layout

**Tech Stack:** HTML5, Tailwind CSS (CDN), Vanilla JS

[**Launch Demo →**](https://peisi0.github.io/fun_web/eng/)

---

### 8. **VM–7 Voice Machine** - Pro Hardware-Style Audio Recorder
**Path:** `/voice_machine`

A Teenage Engineering **Field System** × **Nothing monochrome dot-matrix LED** pro voice memo workstation with real-time DSP, multi-format transcoding, and a self-signable native iOS `.ipa`.

**Features:**
- 🎛️ Natural Silver & Matte Black anodized aluminum hardware UI with TP–7 flywheel scrubbing, T-arm rocker, and 4 rotary encoders
- ⬛ Nothing-style monochrome `25×5` dot-matrix LED bar & `4×6` dot-matrix OLED timecode
- 🎚️ 32-bit float PCM recording, surgical parametric EQ with live `SOLO` bandpass audition, compressor, gate, tape saturation & IR reverb
- 🔄 Pure client-side transcoding to `WAV`, `FLAC`, `AIFF`, `MP3`, `M4A (AAC)`, and `WEBM (Opus)`
- 📱 Self-signable unsigned `arm64` iOS `.ipa` with native Taptic Engine haptics & iOS Share Sheet export

**Tech Stack:** Web Audio API, TypeScript, React, Vite Single-File, Swift `WKWebView`

[**Launch Demo →**](https://peisi0.github.io/fun_web/voice_machine/) | [**Download iOS .IPA (`vm7-v1.0.0`) →**](https://github.com/peisi0/fun_web/releases/tag/vm7-v1.0.0) | [**Read Docs →**](https://peisi0.github.io/fun_web/voice_machine/README.md)

---

## 🛠️ Technologies Used

| Technology | Purpose |
|------------|---------|
| **HTML5** | Semantic markup and structure |
| **CSS3** | Styling, animations, flexbox/grid layouts |
| **JavaScript ES6+** | Interactive logic, DOM manipulation |
| **CSS Variables** | Dynamic theming and state management |
| **PWA APIs** | Offline support and app installation |
| **KaTeX** | Mathematical formula rendering |
| **Font Awesome** | Icon library (where applicable) |

---

## 🚀 Getting Started

### Quick Start

1. **Clone the repository:**
   ```bash
   git clone https://github.com/peisi0/fun_web.git
   cd fun_web
   ```

2. **Open in browser:**
   ```bash
   # Open the main index
   open index.html

   # Or open individual projects
   open ourchat/index.html
   open thermometer/index.html
   ```

3. **Or use a local server:**
   ```bash
   # Python 3
   python -m http.server 8000

   # Node.js
   npx serve

   # PHP
   php -S localhost:8000
   ```

   Then visit `http://localhost:8000`

### No Build Required! 🎉

All projects run directly in the browser without any build step, transpilation, or dependencies.

---

## 📁 Project Structure

```
fun_web/
├── index.html              # Main landing page
├── README.md               # This file
│
├── ourchat/                # WeChat Clone
│   ├── index.html
│   ├── manifest.json
│   ├── icon.png
│   ├── sw.js              # Service Worker (PWA)
│   └── README.md
│
├── thermometer/           # Neon Thermometer
│   └── index.html
│
├── tt/                    # Smart App Banner
│   ├── index.html
│   └── README.md
│
├── c_chess/               # Xiangqi Master
│   └── index.html
│
├── chist/                 # Historical Timeline
│   └── index.html
│
├── eng/                   # Healthy Habits Slides
│   └── index.html
│
├── voice_machine/         # VM–7 Voice Machine (Web Demo + iOS IPA Source)
│   ├── index.html
│   ├── README.md
│   └── source/
│
└── web/                   # Chemistry Quiz
    ├── index.html
    └── README.md
```

---

## 🎨 Design Philosophy

### Why Vanilla?

- **🚀 Zero Build Time:** Instant refresh, no compilation
- **📦 No Dependencies:** No node_modules, no package.json
- **🎯 Learning Focused:** Understand core web APIs
- **⚡ Performance:** Minimal bundle size, fast load times
- **🔧 Maintainability:** Simple, readable code

### Mobile-First Approach

All projects are designed with mobile devices in mind:
- Touch-optimized interactions
- Responsive layouts
- Viewport optimization
- Performance considerations

---

## 💡 Key Learnings

### Techniques Demonstrated

1. **Single Page Applications (SPA)**
   - Tab switching without page reload
   - Dynamic content loading
   - State management with vanilla JS

2. **CSS Animations & Transitions**
   - Smooth UI transitions
   - Keyframe animations
   - Transform effects

3. **Mobile-First Design**
   - Flexible layouts
   - Touch event handling
   - Viewport management

4. **Progressive Web Apps (PWA)**
   - Service Workers
   - Manifest files
   - Offline functionality

5. **Interactive Visualizations**
   - Real-time data representation
   - Dynamic color mapping
   - Particle systems

---

## 🤝 Contributing

Contributions are welcome! Here's how you can help:

1. **Add new projects:** Create a new folder with `index.html` and `README.md`
2. **Improve existing ones:** Fix bugs, enhance UI, add features
3. **Documentation:** Improve README files, add comments
4. **Report issues:** Found a bug? Let us know!

### Contribution Guidelines

- Use vanilla JavaScript (no frameworks)
- Keep dependencies minimal
- Write clean, commented code
- Test on mobile devices
- Update documentation

---

## 📄 License

MIT License - feel free to use these projects for learning and inspiration!

---

## 🔗 Links

- **Live Site:** [https://peisi0.github.io/fun_web/](https://peisi0.github.io/fun_web/)
- **GitHub:** [https://github.com/peisi0/fun_web](https://github.com/peisi0/fun_web)

---

## 🌟 Acknowledgments

Built with ❤️ using nothing but web standards and creativity.

**Special Thanks:**
- The web platform for being awesome
- CSS for making beautiful things possible
- JavaScript for bringing it all to life

---

## 📬 Contact

Have questions or suggestions? Open an issue or reach out!
Or, open [**Caridon University**](https://peisi0.github.io/Caridon/) to ask for more! 
