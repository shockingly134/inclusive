from pathlib import Path
from html import escape
P=Path(__file__).resolve().parent
W,H=1000,760
BG='#0B0C0E';PANEL='#141619';INK='#ECEAE4';MUTED='#8B9097';LINE='#383D44';RED='#FF4A2E'
def text(x,y,s,size=40,col=INK,weight=500,anchor='start'):
 return f'<text x="{x}" y="{y}" fill="{col}" font-size="{size}" font-weight="{weight}" text-anchor="{anchor}">{escape(s)}</text>'
def path(d,col=RED,width=4,dash=''):
 return f'<path d="{d}" fill="none" stroke="{col}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round"'+(f' stroke-dasharray="{dash}"'if dash else '')+'/>'
def line(x,y,xx,yy,col=LINE,width=2,dash=''):return path(f'M{x} {y} L{xx} {yy}',col,width,dash)
def box(x,y,w,h,col=LINE,fill=PANEL,dash=''):
 return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{fill}" stroke="{col}" stroke-width="2"'+(f' stroke-dasharray="{dash}"'if dash else '')+'/>'
def arrow(x,y,xx,yy,col=RED):
 import math
 a=math.atan2(yy-y,xx-x);n=13
 return line(x,y,xx,yy,col,4)+path(f'M{xx-n*math.cos(a-.55)} {yy-n*math.sin(a-.55)} L{xx} {yy} L{xx-n*math.cos(a+.55)} {yy-n*math.sin(a+.55)}',col,4)
def circle(x,y,r,col=RED,fill='none'):return f'<circle cx="{x}" cy="{y}" r="{r}" stroke="{col}" stroke-width="3" fill="{fill}"/>'
def write(name,body):
 s=f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}"><g font-family="Atkinson Hyperlegible Next,Arial,sans-serif">'+body+'</g></svg>'
 (P/name).write_text(s)
# Diagram 1: data physically stops at the privacy boundary.
s=text(38,62,'Private stays on device',58,INK,700)+text(38,110,'HYBRID INFERENCE',26,MUTED,500)
s+=line(38,139,960,139)
s+=box(38,182,407,352)+text(70,237,'YOUR DEVICE',28,MUTED)+text(70,301,'Gemini Nano',49,INK,700)+text(70,361,'Private notes',36)+text(70,408,'Family summaries',36)
s+=text(70,488,'No cloud fallback',30,RED,700)
s+=line(500,170,500,566,RED,3,'9 10')+text(500,605,'Privacy boundary',30,RED,600,'middle')
s+=box(556,182,406,352)+text(588,237,'CLOUD',28,MUTED)+text(588,300,'Gemini 2.5 Flash',42,INK,700)+text(588,360,'Venue text + media',34)+text(588,407,'Names + notes removed',30,MUTED)
s+=arrow(401,449,596,449)+text(500,423,'Needs only',26,RED,600,'middle')
s+=text(38,685,'Server: validate evidence → calculate rankings',35,INK,600)
write('hybrid.svg',s)
# Diagram2: sources converge on checks, not blind trust.
s=text(38,62,'An observation needs a source',53,INK,700)+text(38,110,'EVIDENCE GATE',26,MUTED)+line(38,139,960,139)
for y,title,detail in [(198,'TEXT','Exact quote'),(327,'PHOTO','Valid image region'),(456,'VIDEO','Valid media + time')]:
 s+=text(38,y,title,27,MUTED)+text(38,y+44,detail,36,INK,600)+arrow(380,y+18,511,y+18)
s+=box(514,182,186,373,RED)+text(607,325,'SOURCE',32,INK,700,'middle')+text(607,372,'CHECK',35,INK,700,'middle')
s+=arrow(700,282,810,282)+text(827,279,'Kept',37,INK,700)+text(827,319,'Matched',27,MUTED)
s+=arrow(700,458,810,458)+text(827,453,'Rejected',33,RED,700)+text(827,496,'Unsupported',25,MUTED)
s+=line(38,607,960,607)+text(38,667,'No verified detail?',36,INK,700)+text(38,715,'Keep the unknown visible.',34,MUTED)
write('evidence.svg',s)
# Diagram3: exact implemented score weights; missing evidence is not a positive.
s=text(38,62,'A score for this group',57,INK,700)+text(38,110,'DETERMINISTIC SERVER CALCULATION',25,MUTED)+line(38,139,960,139)
for y,label,pc in [(200,'Venue fit',55),(304,'Journey',25),(408,'Budget',10),(512,'Evidence confidence',10)]:
 s+=text(38,y,label,39,INK,600)+text(950,y,str(pc)+'%',39,RED,700,'end')
 s+=box(38,y+20,912,21,LINE,LINE)+f'<rect x="38" y="{y+20}" width="{912*pc/100}" height="21" fill="{RED}"/>'
s+=line(38,577,960,577)+text(38,632,'Critical barrier → score penalty',38,RED,700)+text(38,691,'Older evidence carries less weight.',32,MUTED)+text(38,735,'Need weights: critical 5  ·  must 3  ·  prefer 1.2',28,MUTED)
write('matrix.svg',s)
# Diagram4: a change travels through a feedback loop; no invented scores.
s=text(38,62,'Change one thing. Recalculate.',51,INK,700)+text(38,110,'WHAT-IF PLANNING',26,MUTED)+line(38,139,960,139)
s+=text(38,228,'Arrival method',43,INK,700)+text(38,280,'or visit time',43,INK,700)+arrow(360,253,536,253)
s+=box(540,188,420,132,RED)+text(750,248,'Same evidence',42,INK,700,'middle')+text(750,290,'Same scoring rules',29,MUTED,500,'middle')
s+=arrow(750,320,750,414)+box(540,420,420,146)+text(750,482,'Updated score',43,INK,700,'middle')+text(750,530,'See what helped',32,MUTED,500,'middle')
s+=arrow(540,493,374,493)+text(38,480,'Still a barrier?',42,RED,700)+text(38,531,'Compare alternatives',32,INK,600)
s+=path('M210 561 L210 617 L750 617 L750 581',LINE,3,'8 9')
s+=text(38,702,'Unknowns remain visible after every change.',35,MUTED)
write('rescore.svg',s)
print('Four SVG diagrams written, 1000×760, transparent')
s=text(38,62,'Match each need to evidence',55,INK,700)+text(38,112,'ILLUSTRATIVE CELLS · NO VENUE RESULT',28,MUTED)+line(38,145,960,145)
for x,label in [(530,'Photo'),(700,'Review'),(870,'Video')]:s+=text(x,212,label,40,INK,600,'middle')
for x in [410,615,785,960]:s+=line(x,240,x,624,LINE,2)
for y in [240,368,496,624]:s+=line(38,y,960,y,LINE,2)
for y,label in [(320,'Step-free'),(448,'Quieter'),(576,'Rest stops')]:s+=text(38,y,label,43,INK,600)
def mark(x,y,key):
 if key=='+':return path(f'M{x-23} {y} L{x-5} {y+20} L{x+29} {y-25}',INK,7)
 if key=='-':return path(f'M{x-22} {y-22} L{x+22} {y+22} M{x+22} {y-22} L{x-22} {y+22}',RED,6)
 return text(x,y+17,'?',58,MUTED,500,'middle')
for y,vals in [(300,['+','?','+']),(428,['?','-','?']),(556,['+','+','?'])]:
 for x,k in zip([530,700,870],vals):s+=mark(x,y,k)
s+=mark(64,683,'+')+text(108,698,'Supports',32,INK)+mark(371,683,'-')+text(416,698,'Concern',32,INK)+mark(667,683,'?')+text(712,698,'Unknown',32,MUTED)
s+=text(38,750,'Unknown is not confirmation.',32,MUTED)
write('needs-matrix.svg',s)
