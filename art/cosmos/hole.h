// Event Horizon: light really bends here. Every ray is followed step by step round the black hole, so the far side of the glowing disc
// shows above and below the shadow by itself, the side that spins towards you is brighter and bluer, and the stars behind smear into rings.
static v3 hole_sky(v3 d, float pxw) {
  v3 c = stars(d, 11, pxw * .36f, 1.0f); float n = fbm(add(sc(d, 2.1f), V(3, 1, 7)), 5), m = fbm(add(sc(d, 3.7f), V(9, 2, 1)), 5), k = ss(.46f, .82f, n);
  c = mad(c, V(.30f, .07f, .52f), k * .20f * (0.4f + m)); c = mad(c, V(.05f, .16f, .55f), ss(.5f, .85f, m) * .14f); return mad(c, V(.004f, .002f, .010f), 1);
}
static float hole_tex(float r, float th, float y, float t) { // streaks of plasma, the inner ones faster
  FLOW(t, ph, w) float s = 0, om = 7.2f / powf(r, 1.5f);
  for (int i = 0; i < 2; i++) { float a = th + om * (ph[i] - .5f) * 3.1f + i * 2.1f; v3 p = V(cosf(a) * r * .95f, sinf(a) * r * .95f, r * 2.2f + y * 3 + i * 11); // stretched along the orbit
    float n = fbm(V(cosf(a) * 1.7f + i * 9, sinf(a) * 1.7f, r * 4.2f + y * 2), 5) * .72f + fbm(p, 4) * .28f; s += w[i] * n; }
  return s;
}
static px hole(float x, float y, float t, char kind, float pxw) {
  cam c; float incl = .17f, dist = 17, z = 2.0f, port = 0, rot = -.30f;
  if (kind == 'b') { // the frame: the disc itself, seen from above, runs round your picture
    float r = sqrtf(x * x + y * y), th = atan2f(y, x), in = .60f, u = (r - in) / .36f; px o = { { 0, 0, 0 }, 0 }; if (u < -.06f || u > 1) return o; float R = 2.6f + sat(u) * 5.2f;
    float n = hole_tex(R, th, 0, t), d = ss(-.05f, .04f, u) * powf(1 - sat(u), 1.25f), str = ss(.40f, .70f, n), dop = .62f + .62f * cosf(th - 2.4f - t * TAU);
    v3 hot = mix3(V(1.5f, .42f, .10f), V(1.35f, 1.15f, 1.05f), sat((1 - u) * 1.1f - .55f + .5f * str)); hot = mix3(hot, V(.62f, .26f, 1.45f), ss(.45f, 1, u) * .85f);
    o.c = sc(hot, d * (.04f + .92f * str) * (.30f + dop)); float ring = expf(-powf((r - .612f) / .010f, 2)); o.c = mad(o.c, V(1.5f, 1.25f, .95f), ring * (.35f + .6f * dop)); o.a = sat(d * .75f * (.25f + str)); return o; }
  if (kind == 'p') { dist = 17; z = 1.80f; port = .72f; } else if (kind == 'g') { z = 2.35f; rot = -.22f; x -= .92f; y += .04f; incl = .14f; } else if (kind == 'n') { z = 3.6f; x -= 2.4f; rot = -.10f; incl = .11f; dist = 15; } else if (kind == 's') z = 1.9f;
  float br = 1 + .05f * sinf(TAU * t); c = look(V(0, sinf(incl) * dist, -cosf(incl) * dist), V(0, 0, 0), rot, z); v3 d = ray(&c, x, y), p = c.ro; v3 col = V(0, 0, 0); float tr = 1; v3 hh = cross(p, d); float h2 = dot(hh, hh); int fell = 0;
  v3 v = d; for (int i = 0; i < 420; i++) {
    float r2 = dot(p, p), r = sqrtf(r2); if (r < 1.0f) { fell = 1; break; } if (r > 24 && dot(p, v) > 0) break;
    float near = fabsf(p.y), st = cl(.075f * r, .025f, 1.1f); if (r < 10.5f) { float lim = fmaxf(.045f, near * .45f); if (st > lim) st = lim; }
    if (near < .5f && r > 2.4f && r < 9.8f) { float hgt = .055f + .030f * r, g = expf(-(p.y * p.y) / (hgt * hgt)); if (g > .02f) { float u = (r - 2.55f) / (kind == 'p' ? 5.9f : 7.1f), edge = ss(-.02f, .05f, u) * powf(sat(1 - u), 1.3f); if (edge > .001f) {
          float th = atan2f(p.z, p.x), n = hole_tex(r, th, p.y, t), den = g * edge * (.03f + 2.9f * powf(ss(.40f, .74f, n), 1.5f)); float sp = .50f / sqrtf(r * .42f); v3 vel = V(-p.z / r * sp, 0, p.x / r * sp); float dop = 1 / (1 + dot(vel, norm(v))); dop = powf(dop, 2.1f);
          float heat = sat(1.12f - u * 1.5f + (n - .5f) * .7f); v3 e = mix3(V(1.30f, .20f, .22f), V(1.6f, .62f, .16f), sat(heat * 2)); e = mix3(e, V(1.5f, 1.35f, 1.2f), ss(.5f, 1.05f, heat)); e = mix3(e, V(.62f, .16f, 1.15f), ss(.5f, 1, u) * .7f); if (dop > 1) e = mix3(e, V(.85f, 1.12f, 1.75f), sat((dop - 1) * .42f)); 
          float a = 1 - expf(-den * st * 2.6f); col = mad(col, e, tr * a * dop * (.20f + .62f * heat * heat * heat) * br); tr *= 1 - a * .82f; if (tr < .01f) break; } } }
    v3 ac = sc(p, -1.5f * h2 / (r2 * r2 * r)); v = mad(v, ac, st); p = mad(p, v, st);
  }
  px o; float al = 1 - tr; v3 sky = V(0, 0, 0); if (!fell) { sky = hole_sky(norm(v), kind == 'n' ? pxw * .5f : pxw); }
  if (port > 0) { float r = sqrtf(x * x + y * y), in = 1 - ss(port - .012f, port + .004f, r); float a = atan2f(y, x); sky = mad(sky, V(.16f, .04f, .36f), .13f * ss(.35f, port, r)); col = mad(col, sky, tr * in); // the portal: space is only inside the round window, the disc sticks out of it
    float rim = expf(-powf((r - port) / .011f, 2)), glow = expf(-fabsf(r - port) / .045f) * .35f; col = mad(col, mix3(V(1.5f, .72f, .28f), V(.55f, .35f, 1.7f), .5f + .5f * sinf(a * 2 + TAU * t)), (rim * .8f + glow * .30f * (1 - in)) * (tr * .8f + .2f)); al = fmaxf(al, fmaxf(in, sat(rim))); al = sat(al * 1.15f); o.c = col; o.a = al > .97f ? 1 : al; return o; }
  if (kind == 's') { float r = sqrtf(x * x + y * y), f = ss(.98f, .42f, r + .10f * (vn(V(x * 3, y * 3, 2)) - .5f)); o.c = mad(col, sky, tr * f); o.a = fell ? 1 : fmaxf(al, f); if (o.a > .985f) o.a = 1; return o; } // for the win effect: a round hole in the room, with the sky fading out at its edge
  o.c = mad(col, sky, tr); o.a = 1; return o;
}
