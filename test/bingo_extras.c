// Summit Bingo's special games: how often a strip wins, how soon, and how often it takes the pot.
// gcc -O3 -march=native -o /tmp/bx test/bingo_extras.c -lm && /tmp/bx 2000000
// Double Numbers: 3 cards a strip, two numbers in every square. Summit Pot: 3 ordinary cards. The first full card of all strips wins.
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>
#include <math.h>
static uint64_t s[2]; static inline uint64_t rn(void){uint64_t a=s[0],b=s[1];s[0]=b;a^=a<<23;s[1]=a^b^(a>>17)^(b>>26);return s[1]+b;} static inline int rk(int k){return (int)((rn()>>32)*(uint64_t)k>>32);}
static int cmpi(const void*a,const void*b){return *(int*)a-*(int*)b;}
int main(int c,char**v){long N=c>1?atol(v[1]):500000;s[0]=0x9E3779B97F4A7C15ull;s[1]=0xD1B54A32D192ED03ull;
  int strips=60,cards=strips*3;
  for(int dual=1;dual>=0;dual--){int lim=dual?40:56;long hits=0,first=0;double sum=0,shareW=0;static long at[76],potAt[76];memset(at,0,sizeof at);memset(potAt,0,sizeof potAt);
    for(long g=0;g<N;g++){int t[76],b[75];for(int i=0;i<75;i++)b[i]=i+1;for(int i=74;i>0;i--){int j=rk(i+1),x=b[i];b[i]=b[j];b[j]=x;}for(int i=0;i<75;i++)t[b[i]]=i+1;
      int best=99,cnt=0,ws[180];for(int k=0;k<cards;k++){int full=0;for(int L=0;L<5&&full<=best;L++){int p[15];for(int i=0;i<15;i++)p[i]=i;int need=dual?10:5;for(int i=0;i<need;i++){int j=i+rk(15-i),x=p[i];p[i]=p[j];p[j]=x;}
          for(int r=0;r<5;r++){if(L==2&&r==2)continue;int a=t[L*15+p[r]+1];if(dual){int d=t[L*15+p[r+5]+1];if(d<a)a=d;}if(a>full)full=a;}}
        if(full<best){best=full;cnt=0;}if(full==best)ws[cnt++]=k/3;}
      sum+=best;at[best]++;int u=0,last=-1;for(int i=0;i<cnt;i++)if(ws[i]!=last){u++;last=ws[i];}first+=u;for(int q=best;q<76;q++)potAt[q]+=u;if(best<=lim)hits+=u;}
    printf("%s: first full card after %.2f balls; a strip shares the prize 1 in %.1f; in %d balls or fewer 1 in %.0f strips\n",dual?"Double Numbers":"Summit Pot",sum/N,(double)N*strips/first,lim,(double)N*strips/hits);
    for(int q=lim-3;q<=lim+3;q++)printf("   within %d: 1 in %.0f\n",q,(double)N*strips/potAt[q]);
    long acc=0;printf("   the race ends by:");for(int q=30;q<76;q++){acc+=at[q];if(q%3==0)printf(" %d:%.0f%%",q,100.0*acc/N);}printf("\n");}
}
