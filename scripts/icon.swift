import Cocoa
let image=NSImage(size:NSSize(width:1024,height:1024));image.lockFocus()
NSColor(calibratedRed:0.15,green:0.42,blue:0.35,alpha:1).setFill()
NSBezierPath(roundedRect:NSRect(x:30,y:30,width:964,height:964),xRadius:210,yRadius:210).fill()
NSColor(calibratedRed:0.96,green:0.98,blue:0.97,alpha:1).setFill()
NSBezierPath(roundedRect:NSRect(x:205,y:205,width:614,height:614),xRadius:56,yRadius:56).fill()
NSColor(calibratedRed:0.15,green:0.42,blue:0.35,alpha:1).setStroke()
let pen=NSBezierPath();pen.lineWidth=48;pen.lineCapStyle = .round;pen.move(to:NSPoint(x:344,y:380));pen.line(to:NSPoint(x:652,y:688));pen.stroke()
let line=NSBezierPath();line.lineWidth=25;line.lineCapStyle = .round;line.move(to:NSPoint(x:340,y:332));line.line(to:NSPoint(x:668,y:332));line.stroke()
image.unlockFocus()
let rep=NSBitmapImageRep(data:image.tiffRepresentation!)!
try rep.representation(using:.png,properties:[:])!.write(to:URL(fileURLWithPath:CommandLine.arguments[1]))
