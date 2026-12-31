export class MusicPlayer {
  constructor() {
    this.audio = new Audio();
    this.queue = [];
    this.index = -1;
    this.loop = false;
    this.changed = () => {};
    this.audio.addEventListener('ended', () => this.next());
    for (const event of ['play','pause','error']) this.audio.addEventListener(event, () => this.changed());
  }
  add(url, name, local = false) {
    this.queue.push({url,name,local});
    if (this.index < 0) this.select(0, false);
    this.changed();
  }
  select(index, play = true) {
    if (!this.queue[index]) return;
    this.index = index;
    this.audio.src = this.queue[index].url;
    if (play) this.play();
    this.changed();
  }
  play() {
    if (this.index < 0) return;
    this.audio.play().catch(() => this.changed());
  }
  toggle() {
    if (this.audio.paused) this.play();
    else this.audio.pause();
  }
  next() {
    if (!this.queue.length) return;
    if (this.index + 1 < this.queue.length) this.select(this.index + 1);
    else if (this.loop) this.select(0);
    else { this.audio.pause(); this.changed(); }
  }
  remove(index) {
    const item = this.queue[index];
    if (!item) return;
    const current = index === this.index;
    this.queue.splice(index, 1);
    if (item.local) URL.revokeObjectURL(item.url);
    if (!this.queue.length) {
      this.audio.pause(); this.audio.removeAttribute('src'); this.audio.load(); this.index = -1;
    } else if (current) this.select(Math.min(index, this.queue.length - 1), false);
    else if (index < this.index) this.index--;
    this.changed();
  }
}
