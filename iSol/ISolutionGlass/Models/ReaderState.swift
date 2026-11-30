import Foundation
import Observation
import SwiftUI

enum ScreenMode: String, Codable, Equatable {
    case loading
    case login
    case bookshelf
    case chapters
    case units
    case reader
}

enum ReadingTheme: String, CaseIterable, Identifiable, Codable {
    case original
    case warmPaper
    case lowLight
    case smartDark

    var id: String { rawValue }

    var title: String {
        switch self {
        case .original: return "原色"
        case .warmPaper: return "護眼暖紙"
        case .lowLight: return "夜間微暗"
        case .smartDark: return "智慧深色"
        }
    }

    var subtitle: String {
        switch self {
        case .original: return "保留原版書頁色彩"
        case .warmPaper: return "柔和紙張暖色減輕藍光"
        case .lowLight: return "降低頁面亮度保護雙眼"
        case .smartDark: return "深色背景反轉文字閱讀"
        }
    }

    var systemImage: String {
        switch self {
        case .original: return "sun.max"
        case .warmPaper: return "doc.richtext"
        case .lowLight: return "moon"
        case .smartDark: return "circle.lefthalf.filled"
        }
    }
}

enum DrawingTool: String, CaseIterable, Identifiable, Codable {
    case pointer
    case highlighter
    case drawpen
    case line
    case dottedline
    case text

    var id: String { rawValue }

    var title: String {
        switch self {
        case .pointer: return "選取"
        case .highlighter: return "螢光筆"
        case .drawpen: return "畫筆"
        case .line: return "直線"
        case .dottedline: return "虛線"
        case .text: return "文字"
        }
    }

    var systemImage: String {
        switch self {
        case .pointer: return "cursorarrow"
        case .highlighter: return "highlighter"
        case .drawpen: return "pencil.tip"
        case .line: return "line.diagonal"
        case .dottedline: return "ellipsis"
        case .text: return "textformat"
        }
    }
}

enum WebContentModePreference: String, CaseIterable, Identifiable, Codable {
    case automatic
    case mobile
    case desktop

    var id: String { rawValue }

    var title: String {
        switch self {
        case .automatic: return "自動"
        case .mobile: return "行動版"
        case .desktop: return "桌面版"
        }
    }
}

struct BookshelfBridgeState: Codable, Equatable {
    var currentSubject: String = ""
    var currentGrade: String = ""
    var isListView: Bool = false
    var bookCount: Int = 0
}

struct ModuleBridgeState: Codable, Equatable {
    var subjectTitle: String = ""
    var bookTitle: String = ""
    var unitTitle: String = ""
    var hasGotoPage: Bool = false
}

struct ReaderBridgeState: Codable, Equatable {
    var pageLabel: String = ""
    var zoomLabel: String = "100%"
    var isSpread: Bool = false
    var languageButtonTitle: String = ""
    var hasLanguageButton: Bool = false
    var activeTool: String = "pointer"
    var canUndo: Bool = false
    var canRedo: Bool = false
    var hasPrev: Bool = true
    var hasNext: Bool = true

    var parsedTool: DrawingTool {
        DrawingTool(rawValue: activeTool) ?? .pointer
    }
}

struct BridgeState: Codable, Equatable {
    var screen: ScreenMode = .loading
    var bookshelf: BookshelfBridgeState = BookshelfBridgeState()
    var module: ModuleBridgeState = ModuleBridgeState()
    var reader: ReaderBridgeState = ReaderBridgeState()
}

@MainActor
@Observable
final class AppSettings {
    private enum Keys {
        static let readingTheme = "isol_reading_theme"
        static let useNativeChrome = "isol_use_native_chrome"
        static let autoHideOnPageTurn = "isol_auto_hide_on_page_turn"
        static let webContentMode = "isol_web_content_mode"
    }

    var readingTheme: ReadingTheme {
        didSet { UserDefaults.standard.set(readingTheme.rawValue, forKey: Keys.readingTheme) }
    }

    var useNativeLiquidGlassChrome: Bool {
        didSet { UserDefaults.standard.set(useNativeLiquidGlassChrome, forKey: Keys.useNativeChrome) }
    }

    var autoHideChromeOnPageTurn: Bool {
        didSet { UserDefaults.standard.set(autoHideChromeOnPageTurn, forKey: Keys.autoHideOnPageTurn) }
    }

    var webContentMode: WebContentModePreference {
        didSet { UserDefaults.standard.set(webContentMode.rawValue, forKey: Keys.webContentMode) }
    }

    init() {
        let defaults = UserDefaults.standard
        if let rawTheme = defaults.string(forKey: Keys.readingTheme),
           let theme = ReadingTheme(rawValue: rawTheme) {
            self.readingTheme = theme
        } else {
            self.readingTheme = .original
        }

        if defaults.object(forKey: Keys.useNativeChrome) != nil {
            self.useNativeLiquidGlassChrome = defaults.bool(forKey: Keys.useNativeChrome)
        } else {
            self.useNativeLiquidGlassChrome = true
        }

        self.autoHideChromeOnPageTurn = defaults.bool(forKey: Keys.autoHideOnPageTurn)

        if let rawMode = defaults.string(forKey: Keys.webContentMode),
           let mode = WebContentModePreference(rawValue: rawMode) {
            self.webContentMode = mode
        } else {
            self.webContentMode = .automatic
        }
    }
}
