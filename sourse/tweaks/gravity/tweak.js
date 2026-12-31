// Gravity for jinsb - runs in SpringBoard (no "app" in package.json).
//
// While the switch is on, the icons on screen fall, using UIKit Dynamics. When it goes off every icon goes back to the
// place it had. Nothing is changed until the switch is first turned on.
// The idea and the settings come from Gravity by julioverne. This is a rewrite in JavaScript, not the original code.

const parts = ["UIDynamicAnimator", "UIGravityBehavior", "UICollisionBehavior", "UIDynamicItemBehavior", "UIPushBehavior"];
let ready = !!cls("SBIconView");
for (const name of parts) if (!cls(name)) { ready = false; log(`${name}: NOT found`); }
log(ready ? "the classes are there" : "NOT in this iOS version, the switch does nothing");

let on = true, groups = [], signature = "", motion = null;
let lastExplode = pref("explode");

const num = k => Number(pref(k));
const active = () => ready && on && !!pref("gravity");
const screen = cls("UIScreen").mainScreen().bounds();

// The icons on screen now, grouped by the list view that holds them.
function visibleIcons() {
  const found = {};
  for (const icon of views("SBIconView")) {
    const list = icon.superview();
    if (!list || !icon.window() || icon.isHidden()) continue;
    const name = String(list);
    if (name.indexOf("IconListView") < 0) continue;
    if (!pref("dock") && name.indexOf("Dock") >= 0) continue;
    const r = icon.convertRect_toView_(icon.bounds(), null);
    const x = r[0] + r[2] / 2, y = r[1] + r[3] / 2;
    if (x < 0 || y < 0 || x > screen[2] || y > screen[3]) continue;
    const key = String(list.hash());
    if (!found[key]) found[key] = { list, icons: [], ids: [] };
    found[key].icons.push(icon);
    found[key].ids.push(String(icon.hash()));
  }
  return found;
}
const signatureOf = f => Object.keys(f).sort().map(k => k + ":" + f[k].ids.sort().join(",")).join("|");

function stop() {
  for (const g of groups) {
    g.animator.removeAllBehaviors();
    g.icons.forEach((icon, i) => {
      icon.setTransform_([1, 0, 0, 1, 0, 0]);
      icon.setCenter_(g.centers[i]);
      icon.setIconLabelAlpha_(1);
    });
    g.list.setNeedsLayout();
  }
  groups = [];
  signature = "";
}

function start(found) {
  stop();
  signature = signatureOf(found);
  for (const key in found) {
    const { list, icons } = found[key];
    const centers = icons.map(i => i.center());
    const animator = cls("UIDynamicAnimator").alloc().initWithReferenceView_(list);
    const gravity = cls("UIGravityBehavior").alloc().initWithItems_(icons);
    const walls = cls("UICollisionBehavior").alloc().initWithItems_(icons);
    const items = cls("UIDynamicItemBehavior").alloc().initWithItems_(icons);
    walls.setTranslatesReferenceBoundsIntoBoundary_(true);
    items.setElasticity_(num("bounce"));
    items.setFriction_(num("friction"));
    items.setResistance_(num("resistance"));
    items.setAllowsRotation_(!!pref("rotation"));
    gravity.setGravityDirection_([0, num("force")]);
    animator.addBehavior_(items);
    animator.addBehavior_(walls);
    animator.addBehavior_(gravity);
    whenGone(animator, "removeAllBehaviors");
    if (pref("hideLabel")) icons.forEach(i => i.setIconLabelAlpha_(0));
    groups.push({ list, icons, centers, animator, gravity });
  }
}

function explode() {
  for (const g of groups) {
    for (const icon of g.icons) {
      const push = cls("UIPushBehavior").alloc().initWithItems_mode_([icon], 1);
      push.setAngle_(Math.random() * Math.PI * 2);
      push.setMagnitude_(num("explosion"));
      g.animator.addBehavior_(push);
      after(1, () => g.animator.removeBehavior_(push));
    }
  }
}

// Start again when the icons on screen changed (another page, a folder, an app opened).
function check() {
  if (!active()) return;
  const found = visibleIcons();
  if (signatureOf(found) !== signature) start(found);
}

function tilt() {
  if (!active() || !pref("accel") || !groups.length) return;
  if (!motion) {
    const M = cls("CMMotionManager");
    if (!M) return;
    motion = M.alloc().init();
    motion.startAccelerometerUpdates();
  }
  const data = motion.accelerometerData();
  if (!data) return;
  const a = data.acceleration();
  const f = num("force");
  for (const g of groups) g.gravity.setGravityDirection_([a[0] * f, -a[1] * f]);
}

function stopMotion() {
  if (motion) motion.stopAccelerometerUpdates();
  motion = null;
}

hook("SBIconView", "setIconLabelAlpha:", (self, orig, alpha) => {
  orig(active() && pref("hideLabel") ? 0 : alpha);
});

function apply() {
  const exploding = pref("explode") !== lastExplode;
  lastExplode = pref("explode");
  if (!active()) { stop(); stopMotion(); log("gravity is off"); return; }
  if (!pref("accel")) stopMotion();
  if (exploding && groups.length) explode();
  else start(visibleIcons());
  log("gravity is ON");
}

onSwitch(state => {
  on = state;
  apply();
});
onPrefs(apply);
every(1, check);
every(0.1, tilt);
apply();
log("Gravity for jinsb 0.1 started");
