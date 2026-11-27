import Cocoa
import WebKit

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    var window: NSWindow!
    var web: WKWebView!
    var quitting = false
    var downloads: [WKDownload] = []
    let localURL = URL(string: "http://127.0.0.1:43821/")!

    func applicationDidFinishLaunching(_ notification: Notification) {
        buildMenu()
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1370, height: 880), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = "Paul 画板"
        window.minSize = NSSize(width: 780, height: 560)
        window.setFrameAutosaveName("PaulWhiteboardMainWindow")
        window.center()
        window.delegate = self
        let configuration = WKWebViewConfiguration()
        web = WKWebView(frame: .zero, configuration: configuration)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.autoresizingMask = [.width, .height]
        window.contentView = web
        web.load(URLRequest(url: localURL))
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }
    func buildMenu() {
        let menu = NSMenu()
        let appItem = NSMenuItem(); menu.addItem(appItem)
        let appMenu = NSMenu(); appItem.submenu = appMenu
        appMenu.addItem(withTitle: "关于 Paul 画板", action: #selector(about), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "隐藏 Paul 画板", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        appMenu.addItem(withTitle: "退出 Paul 画板", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let fileItem = NSMenuItem(); menu.addItem(fileItem); let file = NSMenu(title: "文件"); fileItem.submenu = file
        file.addItem(withTitle: "新建画板", action: #selector(newBoard), keyEquivalent: "n")
        file.addItem(withTitle: "保存", action: #selector(saveBoard), keyEquivalent: "s")
        let archive = file.addItem(withTitle: "存入知识库", action: #selector(archiveBoard), keyEquivalent: "s"); archive.keyEquivalentModifierMask = [.command, .shift]
        file.addItem(withTitle: "搜索画板", action: #selector(searchBoard), keyEquivalent: "k")
        let editItem = NSMenuItem(); menu.addItem(editItem); let edit = NSMenu(title: "编辑"); editItem.submenu = edit
        edit.addItem(withTitle: "撤销", action: Selector(("undo:")), keyEquivalent: "z")
        let redo = edit.addItem(withTitle: "重做", action: Selector(("redo:")), keyEquivalent: "z"); redo.keyEquivalentModifierMask = [.command,.shift]
        edit.addItem(.separator())
        for (title,selector,key) in [("剪切","cut:","x"),("复制","copy:","c"),("粘贴","paste:","v"),("全选","selectAll:","a")] {edit.addItem(withTitle:title,action:Selector(selector),keyEquivalent:key)}
        let viewItem = NSMenuItem(); menu.addItem(viewItem); let view = NSMenu(title: "显示"); viewItem.submenu = view
        view.addItem(withTitle: "重新载入", action: #selector(reload), keyEquivalent: "r")
        view.addItem(withTitle: "进入全屏", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f").keyEquivalentModifierMask = [.command,.control]
        let helpItem = NSMenuItem(); menu.addItem(helpItem); let help = NSMenu(title:"帮助"); helpItem.submenu = help
        help.addItem(withTitle:"快捷键与使用帮助",action:#selector(helpBoard),keyEquivalent:"?")
        NSApp.mainMenu = menu
    }
    func js(_ value: String) {web.evaluateJavaScript(value,completionHandler:nil)}
    @objc func newBoard(){js("document.querySelector('.new-board')?.click()")}
    @objc func saveBoard(){js("window.dispatchEvent(new KeyboardEvent('keydown',{key:'s',metaKey:true,bubbles:true}))")}
    @objc func archiveBoard(){js("document.querySelector('.archive-button')?.click()")}
    @objc func searchBoard(){js("window.dispatchEvent(new KeyboardEvent('keydown',{key:'k',metaKey:true,bubbles:true}))")}
    @objc func helpBoard(){js("document.querySelector('.help-fab')?.click()")}
    @objc func reload(){web.reload()}
    @objc func about(){NSApp.orderFrontStandardAboutPanel(options:[.applicationName:"Paul 画板",.applicationVersion:"1.0.0",.credits:NSAttributedString(string:"本地记录 · 画板与笔记 · 知识库归档\n绘图引擎：Excalidraw (MIT)")])}
    func applicationShouldHandleReopen(_ sender:NSApplication,hasVisibleWindows:Bool)->Bool {window.makeKeyAndOrderFront(nil);return true}
    func windowShouldClose(_ sender:NSWindow)->Bool {NSApp.terminate(nil);return false}
    func applicationShouldTerminate(_ sender:NSApplication)->NSApplication.TerminateReply {
        if quitting {return .terminateNow}
        // Wait for the page's save queue. A failed save leaves the window open.
        web.callAsyncJavaScript("return await (window.paulBoardPrepareClose?.() ?? true)",arguments:[:],in:nil,in:.page) { result in
            switch result {
            case .success(let value):
                if let ok=value as? Bool, ok {self.quitting=true;NSApp.reply(toApplicationShouldTerminate:true)}
                else {self.failedClose();NSApp.reply(toApplicationShouldTerminate:false)}
            case .failure: self.failedClose();NSApp.reply(toApplicationShouldTerminate:false)
            }
        }
        return .terminateLater
    }
    func failedClose(){let alert=NSAlert();alert.messageText="当前画板还没有保存成功";alert.informativeText="请先在画板中重试保存，或备份当前内容后再关闭。";alert.addButton(withTitle:"返回画板");alert.beginSheetModal(for:window)}
    func webView(_ webView:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping(WKNavigationActionPolicy)->Void) {
        guard let url=action.request.url else {decisionHandler(.cancel);return}
        if action.shouldPerformDownload {decisionHandler(.download);return}
        if url.scheme=="blob" || url.scheme=="data" {decisionHandler(.allow);return}
        if url.host=="127.0.0.1" && url.port==43821 {decisionHandler(.allow);return}
        if ["https","http","obsidian"].contains(url.scheme ?? "") {NSWorkspace.shared.open(url)}
        decisionHandler(.cancel)
    }
    func webView(_ webView:WKWebView,decidePolicyFor response:WKNavigationResponse,decisionHandler:@escaping(WKNavigationResponsePolicy)->Void){decisionHandler(response.canShowMIMEType ? .allow : .download)}
    func webView(_ webView:WKWebView,navigationAction:WKNavigationAction,didBecome download:WKDownload){download.delegate=self;downloads.append(download)}
    func webView(_ webView:WKWebView,navigationResponse:WKNavigationResponse,didBecome download:WKDownload){download.delegate=self;downloads.append(download)}
    func download(_ download:WKDownload,decideDestinationUsing response:URLResponse,suggestedFilename:String,completionHandler:@escaping(URL?)->Void){
        let panel=NSSavePanel();panel.nameFieldStringValue=suggestedFilename;panel.canCreateDirectories=true
        panel.beginSheetModal(for:window){result in completionHandler(result == .OK ? panel.url : nil)}
    }
    func downloadDidFinish(_ download:WKDownload){downloads.removeAll{$0===download}}
    func download(_ download:WKDownload,didFailWithError error:Error,resumeData:Data?){downloads.removeAll{$0===download}}
    func webView(_ webView:WKWebView,runOpenPanelWith parameters:WKOpenPanelParameters,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping([URL]?)->Void){
        let panel=NSOpenPanel();panel.allowsMultipleSelection=parameters.allowsMultipleSelection;panel.canChooseDirectories=parameters.allowsDirectories
        panel.beginSheetModal(for:window){result in completionHandler(result == .OK ? panel.urls : nil)}
    }
    func webView(_ webView:WKWebView,runJavaScriptAlertPanelWithMessage message:String,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping()->Void){let alert=NSAlert();alert.messageText=message;alert.addButton(withTitle:"确定");alert.beginSheetModal(for:window){_ in completionHandler()}}
    func webView(_ webView:WKWebView,runJavaScriptConfirmPanelWithMessage message:String,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping(Bool)->Void){let alert=NSAlert();alert.messageText=message;alert.addButton(withTitle:"确定");alert.addButton(withTitle:"取消");alert.beginSheetModal(for:window){result in completionHandler(result == .alertFirstButtonReturn)}}
    func webView(_ webView:WKWebView,createWebViewWith configuration:WKWebViewConfiguration,for navigationAction:WKNavigationAction,windowFeatures:WKWindowFeatures)->WKWebView?{if let url=navigationAction.request.url, ["https","http","obsidian"].contains(url.scheme ?? ""){NSWorkspace.shared.open(url)};return nil}
    func webView(_ webView:WKWebView,didFailProvisionalNavigation navigation:WKNavigation!,withError error:Error){
        let alert=NSAlert();alert.messageText="本地画板服务没有启动";alert.informativeText="双击项目目录中的「启动Paul画板.command」恢复服务。\n\(error.localizedDescription)";alert.addButton(withTitle:"重新载入");alert.addButton(withTitle:"关闭");alert.beginSheetModal(for:window){result in if result == .alertFirstButtonReturn {webView.load(URLRequest(url:self.localURL))}}
    }
}
let app=NSApplication.shared
let delegate=AppDelegate()
app.delegate=delegate
app.setActivationPolicy(.regular)
app.run()
