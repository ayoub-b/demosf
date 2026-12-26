// One diffuse bounce from sunlit street walls. The city is extruded, so
// a horizontal ray finds a whole *strip* of wall. For each sun position
// a second ray gives the height of the shadow line on that strip.
#include <algorithm>
#include <array>
#include <cmath>
#include <fstream>
#include <iostream>
#include <vector>
using namespace std;
struct Vec {
    float x,z;
    Vec operator+(Vec b)const{return {x+b.x,z+b.z};}
    Vec operator-(Vec b)const{return {x-b.x,z-b.z};}
    Vec operator*(float s)const{return {x*s,z*s};}
    float dot(Vec b)const{return x*b.x+z*b.z;}
    float cross(Vec b)const{return x*b.z-z*b.x;}
    float length()const{return sqrt(dot(*this));}
};
using RGB=array<float,3>;
struct Wall {float h; RGB diffuse; Vec a,edge,normal;};
struct Sun {Vec dir;float altitude, horizontal;};
const float pi=3.14159265f, cell=16.f, eye=1.55f;
int cols,rows;
vector<vector<Wall>> grid;
int indexAt(int i,int j){return j*cols+i;}
void add(Wall w,Vec b) {
    w.edge=b-w.a;
    float len=w.edge.length();
    if(len<.02f)return;
    w.normal={-w.edge.z/len,w.edge.x/len};
    for(int j=max(0,int(min(w.a.z,b.z)/cell));j<=min(rows-1,int(max(w.a.z,b.z)/cell));j++)
      for(int i=max(0,int(min(w.a.x,b.x)/cell));i<=min(cols-1,int(max(w.a.x,b.x)/cell));i++)
        grid[indexAt(i,j)].push_back(w);
}
// Traverse exact grid boundaries. A segment can span several cells.
template<class Visitor> void trace(Vec p, Vec d, float &limit, Visitor visit) {
    int i=int(p.x/cell),j=int(p.z/cell);
    const int dx=d.x>0?1:-1,dz=d.z>0?1:-1;
    const float stepX=cell/max(abs(d.x),1e-8f),stepZ=cell/max(abs(d.z),1e-8f);
    float tx=abs((i+(dx>0))*cell-p.x)*stepX/cell;
    float tz=abs((j+(dz>0))*cell-p.z)*stepZ/cell;
    float start=0;
    while(start<limit && i>=0 && i<cols && j>=0 && j<rows){
        for(const auto &w:grid[indexAt(i,j)]){
            float denom=d.cross(w.edge);
            if(abs(denom)<1e-6f)continue;
            Vec v=w.a-p;
            float t=v.cross(w.edge)/denom;
            if(t<.025f || t>=limit)continue;
            float u=v.cross(d)/denom;
            if(u>=0 && u<=1)visit(w,t);
        }
        if(tx<tz){start=tx; tx+=stepX; i+=dx;}
        else {start=tz; tz+=stepZ; j+=dz;}
    }
}
using Field=array<RGB,3>;
array<Sun,3> suns;
constexpr int rays=16;
void sample(Vec p,const array<Vec,rays>& dirs,Field& sum){
    for(auto d:dirs){
        float dist=85;
        const Wall* hit=nullptr;
        trace(p,d,dist,[&](const Wall& w,float t){dist=t;hit=&w;});
        if(!hit)continue;
        Vec normal=hit->normal;
        if(normal.dot(d)>0)normal=normal*(-1);
        Vec wall=p+d*dist;
        for(int k=0;k<3;k++){
            const Sun& sun=suns[k];
            float cosine=normal.dot(sun.dir)*sun.horizontal;
            if(cosine<=0)continue;
            float low=eye,limit=115;
            trace(wall,sun.dir,limit,[&](const Wall& w,float t){
                low=max(low,w.h-t*sun.altitude);
                if(low>=hit->h)limit=0;
            });
            if(low>=hit->h)continue;
            // Integrate over elevation in solid angle. Average the cosine
            // response of upward and vertical receivers at pavement level.
            auto sine=[dist](float h){float y=h-eye;return y/sqrt(dist*dist+y*y);};
            float a=sine(low),b=sine(hit->h),mid=.5f*(a+b);
            float weight=cosine*(b-a)*(mid+sqrt(1-mid*mid)/pi)/rays;
            for(int c=0;c<3;c++)sum[k][c]+=weight*hit->diffuse[c];
        }
    }
}
int main(){
    int width,height;
    ifstream in("segments"); if(!(in>>width>>height))return 1;
    cols=(width+1)/2;rows=(height+1)/2;grid.resize(cols*rows);
    Wall w{};Vec b;
    while(in>>w.h>>w.diffuse[0]>>w.diffuse[1]>>w.diffuse[2]>>w.a.x>>w.a.z>>b.x>>b.z)add(w,b);
    int size=width*height;
    vector<char> mask(size*4);
    if(!ifstream("probes",ios::binary).read(mask.data(),mask.size()))return 2;
    array<array<Vec,rays>,4> dirs;
    for(int i=0;i<4;i++)for(int j=0;j<rays;j++){
        float a=(j+(i+.5f)*.25f)*2*pi/rays;
        dirs[i][j]={sin(a),cos(a)};
    }
    for(int k=0;k<3;k++){
        // Same orbit as Sky.setHour, sampled at 08:30, 13:00, 17:30.
        float a=(2+4.5f*k)*pi/13,el=sin(a)*.92f;
        Vec d={cos(a),.12f+.45f*sin(a)};
        float rise=el/d.length();
        suns[k]={d*(1/d.length()),rise,1/sqrt(1+rise*rise)};
    }
    vector<Field> data(size);
    vector<int> counts(size);
    #pragma omp parallel for schedule(dynamic,64) num_threads(3)
    for(int i=0;i<size;i++){
        for(int j=0;j<4;j++) if(mask[4*i+j]){
            Vec p={8.f*(i%width)+2+4*(j%2),8.f*(i/width)+2+4*(j/2)};
            sample(p,dirs[j],data[i]);counts[i]++;
        }
        if(counts[i])for(auto& rgb:data[i])for(float& c:rgb)c/=counts[i];
    }
    // Extend neighbouring exterior samples by one cell under buildings
    // to avoid a dark interpolation fringe on the fronts themselves.
    ofstream out("light.ppm",ios::binary);
    out<<"P6\n"<<width*3<<" "<<height<<"\n255\n";
    for(int y=0;y<height;y++)for(int k=0;k<3;k++)for(int x=0;x<width;x++){
        int i=y*width+x;
        RGB rgb=data[i][k]; int n=counts[i]?1:0;
        if(!n)for(int j=max(0,y-1);j<=min(height-1,y+1);j++)
          for(int l=max(0,x-1);l<=min(width-1,x+1);l++){
            int at=j*width+l;
            if(!counts[at])continue;
            for(int c=0;c<3;c++)rgb[c]+=data[at][k][c];
            n++;
          }
        for(float c:rgb)out.put((unsigned char)round(255*sqrt(min(1.f,c/(max(1,n)*.22f)))));
    }
    return out.good()?0:3;
}
