import Cocoa
import WebKit

final class Smoke: NSObject, WKNavigationDelegate {
    var web: WKWebView!
    func start() {
        NSApp.setActivationPolicy(.prohibited)
        web=WKWebView(frame:NSRect(x:0,y:0,width:1370,height:880))
        web.navigationDelegate=self
        web.load(URLRequest(url:URL(string:"http://127.0.0.1:43822/")!))
        DispatchQueue.main.asyncAfter(deadline:.now()+35){fputs("WebKit smoke timed out\n",stderr);exit(1)}
    }
    func webView(_ webView:WKWebView,didFinish navigation:WKNavigation!){
        web.callAsyncJavaScript("""
        const deadline=Date.now()+15000;
        while(!document.querySelector('.excalidraw canvas')) {
          if(Date.now()>deadline) throw Error(document.querySelector('.fatal')?.innerText || document.querySelector('[role=alert]')?.innerText || 'canvas missing');
          await new Promise(r=>setTimeout(r,100));
        }
        const title=document.querySelector('[aria-label="画板标题"]').value;
        const ok=await window.paulBoardPrepareClose();
        return {title,canvas:!!document.querySelector('canvas'),safeClose:ok,fonts:document.fonts.status};
        """,arguments:[:],in:nil,in:.page){ result in
            switch result {
            case .success(let value): print("WebKit smoke: \(value)");exit(0)
            case .failure(let error): fputs("WebKit smoke failed: \(error)\n",stderr);exit(1)
            }
        }
    }
}
let app=NSApplication.shared;let smoke=Smoke();smoke.start();app.run()
