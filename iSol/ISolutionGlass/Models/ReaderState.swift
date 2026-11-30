import Foundation
import Observation
import SwiftUI
import UIKit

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
        case .original: return "原色紙張"
        case .warmPaper: return "護眼暖紙"
        case .lowLight: return "柔和夜間"
        case .smartDark: return "智慧深色"
        }
    }

    var subtitle: String {
        switch self {
        case .original: return "保留原版教材色彩"
        case .warmPaper: return "暖調紙質減少藍光"
        case .lowLight: return "柔和降亮適合夜間"
        case .smartDark: return "深色反轉文字閱讀"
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

enum PageTurnStyle: String, CaseIterable, Identifiable, Codable {
    case paperCurl
    case slide
    case none

    var id: String { rawValue }

    var title: String {
        switch self {
        case .paperCurl: return "仿真翻頁"
        case .slide: return "流暢滑動"
        case .none: return "即時切換"
        }
    }

    var systemImage: String {
        switch self {
        case .paperCurl: return "book.pages"
        case .slide: return "rectangle.portrait.on.rectangle.portrait.angled"
        case .none: return "bolt"
        }
    }
}

enum EdgeButtonStyle: String, CaseIterable, Identifiable, Codable {
    case standard
    case minimal

    var id: String { rawValue }

    var title: String {
        switch self {
        case .standard: return "標準磨砂"
        case .minimal: return "極簡半透明"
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

struct FilterChipItem: Codable, Equatable, Identifiable, Hashable {
    var id: String
    var label: String
}

struct BookCardItem: Codable, Equatable, Identifiable, Hashable {
    var id: String
    var bookUid: String
    var coverURL: String
    var title: String
    var subjectClasses: [String]
    var gradeClasses: [String]
}

struct ChapterItem: Codable, Equatable, Identifiable, Hashable {
    var id: String
    var title: String
    var isDiagnostic: Bool
}

struct SectionItem: Codable, Equatable, Identifiable, Hashable {
    var id: String
    var title: String
    var pageNo: String
}

struct LastReadRecord: Codable, Equatable {
    var bookId: String
    var bookTitle: String
    var coverURL: String
    var chapterTitle: String
    var pageLabel: String
    var updatedAt: Date
}

struct LoginBridgeState: Codable, Equatable {
    var savedUsername: String = ""
}

struct BookshelfBridgeState: Codable, Equatable {
    var currentSubject: String = ""
    var currentGrade: String = ""
    var currentSubjectFilter: String = ""
    var currentGradeFilter: String = ""
    var isListView: Bool = false
    var subjects: [FilterChipItem] = []
    var grades: [FilterChipItem] = []
    var books: [BookCardItem] = []
}

struct ModuleBridgeState: Codable, Equatable {
    var subjectTitle: String = ""
    var bookTitle: String = ""
    var unitTitle: String = ""
    var bannerURL: String = ""
    var activeTab: String = "content"
    var hasGotoPage: Bool = false
    var chapters: [ChapterItem] = []
    var sections: [SectionItem] = []
}

struct ReaderBridgeState: Codable, Equatable {
    var pageLabel: String = ""
    var zoomLabel: String = "100%"
    var isSpread: Bool = false
    var isPageReady: Bool = false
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
    var hasActiveDialog: Bool = false
    var dialogMessage: String = ""
    var login: LoginBridgeState = LoginBridgeState()
    var bookshelf: BookshelfBridgeState = BookshelfBridgeState()
    var module: ModuleBridgeState = ModuleBridgeState()
    var reader: ReaderBridgeState = ReaderBridgeState()
}

@MainActor
@Observable
final class AppSettings {
    private enum Keys {
        static let readingTheme = "isol_reading_theme"
        static let pageTurnStyle = "isol_page_turn_style"
        static let edgeButtonStyle = "isol_edge_button_style"
        static let autoSpreadByOrientation = "isol_auto_spread_orientation"
        static let useNativeChrome = "isol_use_native_chrome"
        static let readerDimAmount = "isol_reader_dim_amount"
        static let webContentMode = "isol_web_content_mode"
        static let lastRead = "isol_last_read"
    }

    var readingTheme: ReadingTheme {
        didSet { UserDefaults.standard.set(readingTheme.rawValue, forKey: Keys.readingTheme) }
    }

    var pageTurnStyle: PageTurnStyle {
        didSet { UserDefaults.standard.set(pageTurnStyle.rawValue, forKey: Keys.pageTurnStyle) }
    }

    var edgeButtonStyle: EdgeButtonStyle {
        didSet { UserDefaults.standard.set(edgeButtonStyle.rawValue, forKey: Keys.edgeButtonStyle) }
    }

    var autoSpreadByOrientation: Bool {
        didSet { UserDefaults.standard.set(autoSpreadByOrientation, forKey: Keys.autoSpreadByOrientation) }
    }

    var useNativeLiquidGlassChrome: Bool {
        didSet { UserDefaults.standard.set(useNativeLiquidGlassChrome, forKey: Keys.useNativeChrome) }
    }

    var readerDimAmount: Double {
        didSet { UserDefaults.standard.set(readerDimAmount, forKey: Keys.readerDimAmount) }
    }

    var webContentMode: WebContentModePreference {
        didSet { UserDefaults.standard.set(webContentMode.rawValue, forKey: Keys.webContentMode) }
    }

    var lastRead: LastReadRecord? {
        didSet {
            if let lastRead, let data = try? JSONEncoder().encode(lastRead) {
                UserDefaults.standard.set(data, forKey: Keys.lastRead)
            } else {
                UserDefaults.standard.removeObject(forKey: Keys.lastRead)
            }
        }
    }

    init() {
        let defaults = UserDefaults.standard
        if let raw = defaults.string(forKey: Keys.readingTheme),
           let value = ReadingTheme(rawValue: raw) {
            self.readingTheme = value
        } else {
            self.readingTheme = .original
        }

        if let raw = defaults.string(forKey: Keys.pageTurnStyle),
           let value = PageTurnStyle(rawValue: raw) {
            self.pageTurnStyle = value
        } else {
            self.pageTurnStyle = .paperCurl
        }

        if let raw = defaults.string(forKey: Keys.edgeButtonStyle),
           let value = EdgeButtonStyle(rawValue: raw) {
            self.edgeButtonStyle = value
        } else {
            self.edgeButtonStyle = .standard
        }

        if defaults.object(forKey: Keys.autoSpreadByOrientation) != nil {
            self.autoSpreadByOrientation = defaults.bool(forKey: Keys.autoSpreadByOrientation)
        } else {
            self.autoSpreadByOrientation = true
        }

        if defaults.object(forKey: Keys.useNativeChrome) != nil {
            self.useNativeLiquidGlassChrome = defaults.bool(forKey: Keys.useNativeChrome)
        } else {
            self.useNativeLiquidGlassChrome = true
        }

        self.readerDimAmount = defaults.double(forKey: Keys.readerDimAmount)

        if let raw = defaults.string(forKey: Keys.webContentMode),
           let value = WebContentModePreference(rawValue: raw) {
            self.webContentMode = value
        } else {
            self.webContentMode = .automatic
        }

        if let data = defaults.data(forKey: Keys.lastRead),
           let record = try? JSONDecoder().decode(LastReadRecord.self, from: data) {
            self.lastRead = record
        } else {
            self.lastRead = nil
        }
    }
}
