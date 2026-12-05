"""Original mallet score, restrained foley and placed Kokoro voices."""
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy.signal import resample_poly
from math import gcd
P=Path(__file__).resolve().parent
SR=48000
N=20*SR
score=np.zeros((N,2));voice=score.copy();fx=score.copy()
rng=np.random.default_rng(284)
def place(dst,s,start,gain=1,pan=0):
    if s.ndim==1:s=np.column_stack((s*np.sqrt((1-pan)/2),s*np.sqrt((1+pan)/2)))
    a=int(start*SR);b=min(N,a+len(s));dst[a:b]+=s[:b-a]*gain
def mallet(note,dur=1.2,soft=False):
    t=np.arange(int(dur*SR))/SR;f=440*2**((note-69)/12)
    y=np.sin(2*np.pi*f*t)*np.exp(-t/(.75 if soft else .3))
    y+=.25*np.sin(2*np.pi*f*2.76*t)*np.exp(-t/.13)
    y+=.07*np.sin(2*np.pi*f*5.4*t)*np.exp(-t/.055)
    return y*np.minimum(1,t/.003)*np.minimum(1,(dur-t)/.08)
for i,n in enumerate([62,69,66,74,69,66,64,69,67,74,71,67,66,69,74,78]):
    place(score,mallet(n),i*.5+.1,.027,(-.3,.2)[i%2])
for i,n in enumerate([74,78,81,78,76,74,69,74,78,81,85,81,78,74,69,74,78,81,86,81]):
    place(score,mallet(n,1.9,True),9.05+i*.5,.022,(-.25,.25)[i%2])
for at,n,dur in [(9.1,62,2.6),(12.0,67,1.5),(14.55,69,2.0),(17,62,2.6)]:
    t=np.arange(int(dur*SR))/SR;f=440*2**((n-69)/12)
    y=sum(np.sin(2*np.pi*f*k*t)/(k*k) for k in [1,3,5])
    y*=np.minimum(1,t/.25)*np.minimum(1,(dur-t)/.45)
    place(score,y,at,.012,-.1)
for name,at in [('proof',.45),('grandchild',9.3),('closing',14.7)]:
    y,sr=sf.read(P/'voices'/f'{name}.wav')
    if sr!=SR:y=resample_poly(y,SR//gcd(SR,sr),sr//gcd(SR,sr))
    place(voice,y,at,1.15)
def paper(at,d=.25):
    t=np.arange(int(d*SR))/SR;y=rng.normal(0,1,len(t));y=np.convolve(y,np.ones(8)/8,'same')
    place(fx,y*np.sin(np.pi*t/d)**2,at,.024,-.1)
paper(8.7,.28);paper(15.85,.15)
for at in [2.7,5.7]:place(fx,mallet(86,.14),at,.027,.1)
for at,amp in [(13.4,.04),(13.46,.025)]:
    t=np.arange(int(.045*SR))/SR;y=rng.normal(0,1,len(t))*np.exp(-t/.009)
    place(fx,y,at,amp,.15)
t=np.arange(N)/SR;duck=np.ones(N)
for a,b in [(0.3,7.1),(9.15,11.5),(14.5,18.8)]:
    env=np.minimum(np.clip((t-a)/.12,0,1),np.clip((b-t)/.2,0,1));duck*=1-.58*env
quiet=np.ones(N)
for a,b in [(8.68,9),(13.95,14.4)]:
    env=np.minimum(np.clip((t-a)/.06,0,1),np.clip((b-t)/.08,0,1));quiet*=1-.97*env
score*= (duck*quiet*np.minimum(1,(20-t)/.6))[:,None]
mix=voice+score+fx;mix*=min(1,.85/max(.01,np.abs(mix).max()))
(P/'master/assets').mkdir(parents=True,exist_ok=True)
sf.write(P/'master/assets/mix.wav',mix,SR,subtype='PCM_24')
print('20-second stereo mix written')
