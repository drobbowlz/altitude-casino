"""The mountains round the Turbo Strikers arena: a ring of ray-marched snowy peaks by moonlight, unrolled into one wide picture
(src/img/gs-sky.webp, wrapped round the arena by src/strikers3d.js).   python3 art/strikers_sky.py [out.jpg width for a quick look]"""
import asyncio, base64, io, pathlib, sys
from PIL import Image
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]; W = int(sys.argv[2]) if len(sys.argv) > 2 else 3072; H = W * 3 // 16; T = 256
FS = """precision highp float;uniform vec2 res;uniform float x0;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float rid(vec2 p,int n){float a=.5,s=0.,w=1.;for(int i=0;i<9;i++){if(i>=n)break;float v=1.-abs(vn(p)*2.-1.);v*=v;s+=v*a*w;w=clamp(v*1.7,0.,1.);p=mat2(1.62,1.18,-1.18,1.62)*p+vec2(7.3,2.9);a*=.44;}return s;}
float hgt(vec2 p,int n){float r=length(p);float e=smoothstep(6.,13.,r);float b=vn(p*.16+4.)*.75+.42;return (rid(p*.105+vec2(11.,3.),n)*8.6*b-.55)*e*(.6+r*.03);}
void main(){vec2 u=vec2(gl_FragCoord.x+x0,gl_FragCoord.y)/res;float a=u.x*6.2831853;float t=mix(.08,.81,u.y);vec2 d=vec2(cos(a),sin(a));
 vec3 sky=mix(vec3(.018,.062,.13),vec3(.0012,.004,.016),smoothstep(.05,.62,t));vec3 c=sky;
 vec2 sp=vec2(a*70.,t*78.);vec2 g=floor(sp);float s=h1(g+3.7);if(s>.965){vec2 f=fract(sp)-.5-(vec2(h1(g+1.),h1(g+9.))-.5)*.6;c+=vec3(.8,.9,1.)*smoothstep(.11,.0,length(f))*(.25+h1(g+5.));}
 float q=5.,hit=0.,pq=5.;for(int i=0;i<420;i++){float y=q*t;float h=hgt(d*q,7);if(y<h){hit=1.;break;}pq=q;q+=max(.02,(y-h)*.22);if(q>60.)break;}
 if(hit>.5){float lo=pq,hi=q;for(int i=0;i<9;i++){float m=(lo+hi)*.5;if(m*t<hgt(d*m,9))hi=m;else lo=m;}q=hi;vec2 p=d*q;float e=.012+q*.0009;float h=hgt(p,9);vec3 n=normalize(vec3(h-hgt(p+vec2(e,0),9),e,h-hgt(p+vec2(0,e),9)));vec3 L=normalize(vec3(-.45,.62,.55));float df=clamp(dot(n,L),0.,1.);
  float sh=1.;for(int i=1;i<18;i++){float k=float(i)*.16;vec3 o=vec3(p.x,h,p.y)+L*k;if(o.y<hgt(o.xz,6)){sh=.28;break;}}
  float sn=smoothstep(.30,.52,n.y+.16*(vn(p*7.)-.5)+.02*h);vec3 rock=mix(vec3(.05,.075,.125),vec3(.12,.15,.21),vn(p*14.));vec3 snow=vec3(.74,.86,1.);vec3 al=mix(rock,snow,sn);
  vec3 lit=al*(df*sh*vec3(.98,1.02,1.12)*.8+vec3(.05,.10,.20)*(.65+.5*n.y));lit+=al*vec3(.0,.10,.07)*clamp(n.y,0.,1.)*.5;float fog=1.-exp(-max(0.,q-10.)*.028);c=mix(lit,vec3(.02,.065,.13),fog);c=mix(c,vec3(.012,.04,.085),smoothstep(.2,.07,t)*.7);}
 gl_FragColor=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.);}"""
JS = """([FS,W,H,x0,w])=>{const c=document.createElement('canvas');c.width=w;c.height=H;const g=c.getContext('webgl',{preserveDrawingBuffer:true}),P=g.createProgram();for(const [t,s] of [[g.VERTEX_SHADER,'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'],[g.FRAGMENT_SHADER,FS]]){const q=g.createShader(t);g.shaderSource(q,s);g.compileShader(q);if(!g.getShaderParameter(q,g.COMPILE_STATUS))throw new Error(g.getShaderInfoLog(q));g.attachShader(P,q);}g.linkProgram(P);g.useProgram(P);const b=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,b);g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),g.STATIC_DRAW);const l=g.getAttribLocation(P,'p');g.enableVertexAttribArray(l);g.vertexAttribPointer(l,2,g.FLOAT,false,0,0);g.uniform2f(g.getUniformLocation(P,'res'),W,H);g.uniform1f(g.getUniformLocation(P,'x0'),x0);g.viewport(0,0,w,H);g.drawArrays(g.TRIANGLES,0,3);return c.toDataURL('image/png')}"""
async def main():
    o = Image.new('RGB', (W, H))
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-watchdog']); pg = await b.new_page(); pg.set_default_timeout(500000); await pg.set_content('<body></body>')
        for x in range(0, W, T): w = min(T, W - x); o.paste(Image.open(io.BytesIO(base64.b64decode((await pg.evaluate(JS, [FS, W, H, x, w])).split(',', 1)[1]))).convert('RGB'), (x, 0))
        await b.close()
    if len(sys.argv) > 1: o.save(sys.argv[1], quality=90)
    else: o.save(ROOT / 'src/img/gs-sky.webp', quality=74)
    print(o.size)
asyncio.run(main())
