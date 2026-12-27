import cairocffi as c,math
def draw(n):
    s=c.ImageSurface(c.FORMAT_RGB24,n,n);g=c.Context(s);g.scale(n/100,n/100)
    H=lambda h:tuple(int(h[i:i+2],16)/255 for i in(0,2,4))
    g.set_source_rgb(*H('14382D'));g.paint()
    def curve(y,k,col):
        g.move_to(0,100);g.line_to(0,y-10*k);g.curve_to(14,y-26*k,22,y-28*k,31,y-19*k);g.curve_to(42,y-6*k,50,y+2*k,60,y-4*k);g.curve_to(72,y-12*k,80,y-34*k,100,y-30*k);g.line_to(100,100);g.close_path();g.set_source_rgb(*H(col));g.fill()
    curve(66,1,'2F6B55');curve(80,.8,'C6DDAE')
    # track marker triangle, as nailed to trees on NZ tracks
    g.set_line_join(1);g.set_line_width(5);g.move_to(50,16);g.line_to(67,46);g.line_to(33,46);g.close_path();g.set_source_rgb(*H('F26A1B'));g.fill_preserve();g.stroke()
    return s
for n in(180,192,512):draw(n).write_to_png(f'public/icon-{n}.png')
