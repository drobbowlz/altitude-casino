#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>
static int pc[8192], sf[8192]; // bits, longest run (ace high or low)
static uint64_t rs=88172645463325252ULL; static inline uint64_t rn(void){rs^=rs<<13;rs^=rs>>7;rs^=rs<<17;return rs;}
static inline int score(const uint16_t*s){int b=0;for(int i=0;i<4;i++){int v=pc[s[i]]<<13|s[i];if(v>b)b=v;}return b;} // count first, then the ranks as a bit mask (same count: higher mask = higher cards)
int main(int c,char**v){
 for(int m=0;m<8192;m++){pc[m]=__builtin_popcount(m);int x=(m<<1)|(m>>12&1),r=0,b=0;for(int i=0;i<14;i++){if(x>>i&1){r++;if(r>b)b=r;}else r=0;}sf[m]=b;}
 // exact: all C(52,7) hands by suit masks
 long n[8]={0},q[8]={0},tot=0; static long byc[8][8];
 // count per suit mask: iterate suit sizes via DP over (count, longest run) per suit
 static long d[8][8][8]; memset(d,0,sizeof d); d[0][0][0]=1; long (*cur)[8][8]=d; static long e[8][8][8];
 for(int su=0;su<4;su++){memset(e,0,sizeof e);for(int k=0;k<8;k++)for(int a=0;a<8;a++)for(int b=0;b<8;b++){long w=cur[k][a][b];if(!w)continue;for(int m=0;m<8192;m++){int p=pc[m];if(k+p>7)continue;int na=p>a?p:a,nb=sf[m]>b?sf[m]:b;if(nb>7)nb=7;e[k+p][na][nb]+=w;}}memcpy(d,e,sizeof d);}
 for(int a=0;a<8;a++)for(int b=0;b<8;b++){n[a]+=d[7][a][b];q[b]+=d[7][a][b];tot+=d[7][a][b];}
 printf("total %ld\n",tot);for(int i=1;i<8;i++)printf("%d: flush %ld (%.6f)  straight flush %ld (1 in %.0f)\n",i,n[i],(double)n[i]/tot,q[i],(double)tot/q[i]);
 double F[][8]={{0,0,0,0,1,10,100,300},{0,0,0,0,1,10,75,200},{0,0,0,0,2,5,20,150},{0,0,0,0,1,9,75,300}};for(int t=0;t<4;t++){double r=0;for(int i=1;i<8;i++)r+=(double)n[i]/tot*(F[t][i]?F[t][i]+1:0);printf("flush bonus %g/%g/%g/%g edge %.4f%%\n",F[t][7],F[t][6],F[t][5],F[t][4],(1-r)*100);}
 double S[][8]={{0,0,0,7,60,100,1000,8000},{0,0,0,7,60,100,500,1000},{0,0,0,8,50,100,500,1000},{0,0,0,9,50,100,500,1000}};for(int t=0;t<4;t++){double r=0;for(int i=1;i<8;i++)r+=(double)q[i]/tot*(S[t][i]?S[t][i]+1:0);printf("SF bonus %g/%g/%g/%g/%g edge %.4f%%\n",S[t][7],S[t][6],S[t][5],S[t][4],S[t][3],(1-r)*100);}
 // the main game: play a 3-card flush from threshold T up; report EV by threshold and per borderline hand
 long N=atol(v[1]); static double ev[8192]; static long cn[8192]; double e4=0,raise=0;long n4=0,below=0; int dq=3<<13|(1<<7); // nine-high three-card flush: rank bit 7 = nine (2=bit0)
 for(long g=0;g<N;g++){uint64_t used=0;uint16_t h[2][4]={{0}};for(int p=0;p<2;p++)for(int k=0;k<7;k++){int x;do x=rn()%52;while(used>>x&1);used|=1ULL<<x;h[p][x/13]|=1<<(x%13);}
  int a=score(h[0]),b=score(h[1]),na=a>>13,m=na>=6?3:na==5?2:1;double r=b<dq?1:a>b?1+m:a==b?0:-1-m;
  if(na>=4){e4+=r;raise+=m;n4++;}else if(na==3){ev[a&8191]+=r;cn[a&8191]++;}else below++;}
 // cumulative from the top down
 double sum=e4,ra=raise;long cnt=n4,rest=N-n4;double best=-9;int bt=0;for(int m=8191;m>0;m--)if(pc[m]==3&&cn[m]){sum+=ev[m];ra+=cn[m];rest-=cn[m];double t=(sum-rest)/N;if(t>best){best=t;bt=m;}}
 printf("best threshold mask:");for(int i=12;i>=0;i--)if(bt>>i&1)printf(" %c","23456789TJQKA"[i]);printf("  EV %.5f\n",best);
 // around the threshold: average EV by hand
 for(int m=8191;m>0;m--)if(pc[m]==3&&m>=(1<<8|1<<4)&&m<(1<<8|1<<7|1<<6)+40){double t=ev[m]/cn[m];if(t>-1.12&&t<-.88){for(int i=12;i>=0;i--)if(m>>i&1)printf("%c","23456789TJQKA"[i]);printf(" %.3f  ",t);}}puts("");
 for(int q2=0;q2<3;q2++){} int T1=1<<8|1<<6|1<<4;double s2=e4,r2=raise;long c2=n4;for(int m=T1;m<8192;m++)if(pc[m]==3){s2+=ev[m];r2+=cn[m];c2+=cn[m];}printf("T-8-6 and up: EV %.5f, plays %.4f, average total bet %.4f\n",(s2-(N-c2))/N,(double)c2/N,1+r2/N);
}
