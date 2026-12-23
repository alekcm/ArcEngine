// Separate, local-only sculpt mode for the board relief. The brush modifies a sparse layer of
// height offsets (owned by Relief), never the source painting or the game state.
export class TerrainEditor {
    constructor(board) {
        this.board = board;
        this.active = false;
        this.drawing = false;
        this.tool = 'raise';
        this.radius = 80;
        this.power = 2;
        this.target = 0.12;
        this.undoStack = [];
        this.redoStack = [];
        this.strokeBefore = null;
        this.last = null;
        this.bounds = null;
        this.makePanel();
        this.makeBrush();
        this.onKeyDown = e => {
            if (this.active && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.setActive(false); }
        };
        window.addEventListener('keydown', this.onKeyDown, true);
    }

    makePanel() {
        this.root = document.getElementById('terrain-editor');
        if (!this.root) return;
        this.root.innerHTML = `<button class="te-open" type="button">⛰ Рельеф</button>
            <div class="te-panel hidden">
                <header><b>Ручная настройка рельефа</b><button class="te-close" type="button" aria-label="Закрыть">×</button></header>
                <p class="te-help">Ведите ЛКМ по карте. Изменения сохраняются в этом браузере.</p>
                <div class="te-tools" role="group" aria-label="Инструмент">
                    <button type="button" data-tool="raise" class="on">Поднять</button>
                    <button type="button" data-tool="lower">Опустить</button>
                    <button type="button" data-tool="flatten">Выровнять</button>
                    <button type="button" data-tool="smooth">Сгладить</button>
                </div>
                <label>Радиус кисти <output class="te-radius">80 px</output><input class="te-size" type="range" min="12" max="300" step="2" value="80"></label>
                <label>Сила <output class="te-power">2</output><input class="te-strength" type="range" min="1" max="10" step="1" value="2"></label>
                <label class="te-target-row">Высота выравнивания <output class="te-target">0.12</output><input class="te-height" type="range" min="-0.10" max="0.60" step="0.01" value="0.12"></label>
                <div class="te-actions"><button class="te-undo" type="button">↶ Отменить</button><button class="te-redo" type="button">↷ Повторить</button><button class="te-save" type="button">Сохранить</button></div>
                <div class="te-actions"><button class="te-export" type="button">Скачать файл правок</button><button class="te-import" type="button">Загрузить файл правок</button></div>
                <input class="te-file" type="file" accept="application/json,.json" hidden>
                <button class="te-reset" type="button">Сбросить все правки рельефа</button>
                <small class="te-status">Кисть готова</small>
            </div>`;
        this.panel = this.root.querySelector('.te-panel');
        this.openButton = this.root.querySelector('.te-open');
        this.openButton.addEventListener('click', () => this.setActive(!this.active));
        this.root.querySelector('.te-close').addEventListener('click', () => this.setActive(false));
        this.root.querySelectorAll('[data-tool]').forEach(b => b.addEventListener('click', () => {
            this.tool = b.dataset.tool;
            this.root.querySelectorAll('[data-tool]').forEach(x => x.classList.toggle('on', x === b));
            this.root.querySelector('.te-target-row').classList.toggle('hidden', this.tool !== 'flatten');
            this.setStatus('Инструмент: ' + b.textContent);
        }));
        this.root.querySelector('.te-size').addEventListener('input', e => {
            this.radius = Number(e.target.value);
            this.root.querySelector('.te-radius').value = this.radius + ' px';
            this.updateBrushScale();
        });
        this.root.querySelector('.te-strength').addEventListener('input', e => {
            this.power = Number(e.target.value);
            this.root.querySelector('.te-power').value = String(this.power);
        });
        this.root.querySelector('.te-height').addEventListener('input', e => {
            this.target = Number(e.target.value);
            this.root.querySelector('.te-target').value = this.target.toFixed(2);
        });
        this.importFile = this.root.querySelector('.te-file');
        this.root.querySelector('.te-import').addEventListener('click', () => this.importFile.click());
        this.importFile.addEventListener('change', async () => {
            const file = this.importFile.files[0];
            if (!file) return;
            try {
                const ok = this.board.relief.applySculpt(JSON.parse(await file.text()));
                if (!ok) throw new Error('format');
                this.undoStack.length = this.redoStack.length = 0;
                this.updateActions();
                this.board.relief.updateSculptMesh(null);
                this.board.relief.refreshSculptNormals(null);
                this.board.invalidateShadows();
                this.board.resnap();
                this.board.relief.saveSculpt();
                this.setStatus(`Загружено правок: ${this.board.relief.sculptEdits.size}`);
            } catch {
                this.setStatus('Файл не принят — не тот формат или повреждён');
            }
            this.importFile.value = '';
        });
        this.root.querySelector('.te-save').addEventListener('click', () => {
            const ok = this.board.relief.saveSculpt();
            const exported = this.board.relief.exportSculpt();
            if (exported) this.download(exported);
            this.setStatus(ok ? `Сохранено: ${this.board.relief.sculptEdits.size} правок — файл terrain-sculpt.json скачивается` : 'Не удалось сохранить — проверьте хранилище браузера');
        });
        this.root.querySelector('.te-export').addEventListener('click', () => {
            const exported = this.board.relief.exportSculpt();
            if (!exported) { this.setStatus('Правок ещё нет — нечего скачивать'); return; }
            this.download(exported);
            this.setStatus(`Файл terrain-sculpt.json скачивается (${this.board.relief.sculptEdits.size} правок)`);
        });
        this.root.querySelector('.te-undo').addEventListener('click', () => this.undo());
        this.root.querySelector('.te-redo').addEventListener('click', () => this.redo());
        this.root.querySelector('.te-reset').addEventListener('click', () => {
            if (confirm('Сбросить все сохранённые вручную изменения рельефа?')) this.reset();
        });
        this.updateActions();
    }

    makeBrush() {
        const B = globalThis.BABYLON;
        if (!B || !this.board?.scene) return;
        this.brush = B.MeshBuilder.CreateTorus('terrainSculptBrush', { diameter: 1, thickness: 0.018, tessellation: 48 }, this.board.scene);
        this.brush.isPickable = false;
        this.brush.setEnabled(false);
        const mat = new B.StandardMaterial('terrainSculptBrushMaterial', this.board.scene);
        mat.emissiveColor = new B.Color3(0.35, 0.9, 0.45);
        mat.diffuseColor = new B.Color3(0, 0, 0);
        mat.disableLighting = true;
        mat.alpha = 0.9;
        this.brush.material = mat;
        this.updateBrushScale();
    }

    updateBrushScale() {
        if (!this.brush || !this.board.relief?.imgW) return;
        const rx = this.radius * this.board.relief.o.mapW / this.board.relief.imgW;
        const rz = this.radius * this.board.relief.o.mapH / this.board.relief.imgH;
        this.brush.scaling.set(2 * rx, 1, 2 * rz);
    }

    setActive(on) {
        if (!on && this.drawing) this.finishStroke();
        this.active = !!on;
        this.drawing = false;
        const lobby = document.getElementById('lobby');
        if (this.active) {
            this.restoreLobby = !!lobby && !lobby.classList.contains('hidden');
            if (this.restoreLobby) lobby.classList.add('hidden');
        } else if (this.restoreLobby && lobby) {
            lobby.classList.remove('hidden');
            this.restoreLobby = false;
        }
        if (this.panel) this.panel.classList.toggle('hidden', !this.active);
        if (this.openButton) {
            this.openButton.classList.toggle('on', this.active);
            this.openButton.textContent = this.active ? '⛰ Режим рельефа · ВЫКЛ' : '⛰ Рельеф';
        }
        const canvas = this.board.engine.getRenderingCanvas();
        if (this.active) {
            this.freezeCameraDrag(true);
            canvas.style.cursor = 'crosshair';
            this.setStatus(this.board.relief?.loaded
                ? 'ЛКМ — рисовать · колесо — масштаб · WASD — сдвиг камеры · Esc — выйти из режима'
                : 'Рельеф ещё загружается…');
        } else {
            this.freezeCameraDrag(false);
            canvas.style.cursor = '';
            this.brush?.setEnabled(false);
            this.setStatus('Кисть выключена');
        }
    }

    /** In relief mode the pointer drag must paint, not orbit the camera; the wheel
     *  (and keyboard/WASD pan) stay live. Buttons are restored on exit. */
    freezeCameraDrag(on) {
        const input = Object.values(this.board.cam.inputs.attached || {}).find(i => Array.isArray(i.buttons));
        if (!input) return;
        if (on) { this.savedButtons = input.buttons.slice(); input.buttons = [-1, -1, -1]; }
        else if (this.savedButtons) { input.buttons = this.savedButtons; this.savedButtons = null; }
    }

    point() {
        const scene = this.board.scene;
        const pick = scene.pick(scene.pointerX, scene.pointerY, mesh => mesh === this.board.map);
        if (!pick?.hit || !pick.pickedPoint) return null;
        const [x, y] = this.board.relief.pixel(pick.pickedPoint.x, pick.pickedPoint.z);
        if (!this.board.relief.partAt(x, y)) return null;
        return { x, y };
    }

    handlePointer(pi) {
        if (!this.active || !this.board.relief?.loaded) return true;
        const types = globalThis.BABYLON.PointerEventTypes;
        const p = this.point();
        if (pi.type === types.POINTERMOVE) {
            if (p) {
                this.positionBrush(p);
                if (this.drawing) this.dragTo(p);
            } else {
                this.brush?.setEnabled(false);
                if (this.drawing) this.last = null;   // re-entry starts a fresh stamp, no streak
            }
            return true;
        }
        if (pi.type === types.POINTERDOWN && pi.event.button === 0) {
            if (!p) return true;
            this.drawing = true;
            this.strokeBefore = new Map();
            this.redoStack.length = 0;
            this.bounds = null;
            this.last = p;
            this.stamp(p);
            try { this.board.engine.getRenderingCanvas().setPointerCapture(pi.event.pointerId); } catch { /* optional */ }
            return true;
        }
        if ((pi.type === types.POINTERUP || pi.type === types.POINTERDOUBLETAP) && this.drawing) {
            this.finishStroke();
            return true;
        }
        return true;
    }

    positionBrush(p) {
        if (!this.brush) return;
        const relief = this.board.relief;
        this.brush.position.copyFrom(relief.world(p.x, p.y, relief.heightPx(p.x, p.y) + 0.012));
        this.brush.setEnabled(true);
        this.updateBrushScale();
    }

    dragTo(p) {
        if (!this.last) { this.last = p; this.stamp(p); this.positionBrush(p); return; }
        const dx = p.x - this.last.x, dy = p.y - this.last.y;
        const distance = Math.hypot(dx, dy), spacing = Math.max(3, this.radius * 0.14);
        const steps = Math.max(1, Math.ceil(distance / spacing));
        for (let i = 1; i <= steps; i++) this.stamp({ x: this.last.x + dx * i / steps, y: this.last.y + dy * i / steps });
        this.last = p;
        this.positionBrush(p);
    }

    stamp(p) {
        const relief = this.board.relief, step = relief.sculptStep;
        const gx0 = Math.max(0, Math.floor((p.x - this.radius) / step));
        const gx1 = Math.min(relief.sculptGridW - 1, Math.ceil((p.x + this.radius) / step));
        const gy0 = Math.max(0, Math.floor((p.y - this.radius) / step));
        const gy1 = Math.min(relief.sculptGridH - 1, Math.ceil((p.y + this.radius) / step));
        const range = this.radius, power = this.power;
        const bounds = { x0: p.x - range - step, y0: p.y - range - step, x1: p.x + range + step, y1: p.y + range + step };
        this.bounds = this.bounds ? {
            x0: Math.min(this.bounds.x0, bounds.x0), y0: Math.min(this.bounds.y0, bounds.y0),
            x1: Math.max(this.bounds.x1, bounds.x1), y1: Math.max(this.bounds.y1, bounds.y1),
        } : bounds;
        const changes = [];
        for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
            const x = gx * step, y = gy * step, dist = Math.hypot(x - p.x, y - p.y);
            if (dist > range) continue;
            const part = relief.partAt(x, y);
            if (!part) continue;
            const falloff = 1 - smoothstep(0.45, 1, dist / range);
            if (falloff <= 0) continue;
            const key = gy * relief.sculptGridW + gx;
            const old = relief.sculptEdits.get(key) || 0;
            if (!this.strokeBefore.has(key)) this.strokeBefore.set(key, old);
            const base = relief.baseHeightPx(x, y), current = base + old;
            let next = old;
            if (this.tool === 'raise') next += 0.003 * power * falloff;
            else if (this.tool === 'lower') next -= 0.003 * power * falloff;
            else if (this.tool === 'flatten') next += (this.target - current) * Math.min(0.65, 0.12 * power * falloff);
            else if (this.tool === 'smooth') {
                const d = Math.max(6, range * 0.22);
                const around = [[x - d, y], [x + d, y], [x, y - d], [x, y + d]].filter(([xx, yy]) => relief.partAt(xx, yy));
                if (around.length) {
                    const avg = around.reduce((sum, [xx, yy]) => sum + relief.heightPx(xx, yy), 0) / around.length;
                    next += (avg - current) * Math.min(0.8, 0.12 * power * falloff);
                }
            }
            if (Math.abs(next) < 0.0001) relief.sculptEdits.delete(key);
            else relief.sculptEdits.set(key, next);
            changes.push([gx, gy]);
        }
        if (changes.length) {
            relief.updateSculptMesh(bounds);
            this.board.invalidateShadows();
        }
    }

    finishStroke() {
        this.drawing = false;
        if (!this.strokeBefore?.size) { this.strokeBefore = null; return; }
        const after = new Map();
        for (const key of this.strokeBefore.keys()) after.set(key, this.board.relief.sculptEdits.get(key) || 0);
        const stroke = { before: this.strokeBefore, after, bounds: this.bounds };
        this.undoStack.push(stroke);
        if (this.undoStack.length > 30) this.undoStack.shift();
        this.redoStack.length = 0;
        this.updateActions();
        this.board.relief.refreshSculptNormals(stroke.bounds);
        this.board.resnap();
        const saved = this.board.relief.saveSculpt();
        this.setStatus(saved ? 'Изменения сохранены локально' : 'Не удалось сохранить — проверьте хранилище браузера');
        this.strokeBefore = null;
        this.bounds = null;
    }

    restore(stroke, side) {
        for (const [key, value] of stroke[side]) {
            if (value) this.board.relief.sculptEdits.set(key, value);
            else this.board.relief.sculptEdits.delete(key);
        }
        this.board.relief.updateSculptMesh(stroke.bounds);
        this.board.relief.refreshSculptNormals(stroke.bounds);
        this.board.invalidateShadows();
        this.board.resnap();
        this.board.relief.saveSculpt();
        this.updateActions();
    }

    undo() {
        const stroke = this.undoStack.pop();
        if (!stroke) return;
        this.restore(stroke, 'before');
        this.redoStack.push(stroke);
        this.updateActions();
        this.setStatus('Последняя кисть отменена');
    }

    redo() {
        const stroke = this.redoStack.pop();
        if (!stroke) return;
        this.restore(stroke, 'after');
        this.undoStack.push(stroke);
        this.updateActions();
        this.setStatus('Правка восстановлена');
    }

    reset() {
        const relief = this.board.relief;
        relief.sculptEdits.clear();
        relief.updateSculptMesh(null);
        relief.refreshSculptNormals(null);
        this.board.invalidateShadows();
        this.board.resnap();
        relief.saveSculpt();
        this.undoStack.length = this.redoStack.length = 0;
        this.updateActions();
        this.setStatus('Все ручные правки сброшены');
    }

    updateActions() {
        if (!this.root) return;
        this.root.querySelector('.te-undo').disabled = !this.undoStack.length;
        this.root.querySelector('.te-redo').disabled = !this.redoStack.length;
    }

    download(payload) {
        const url = URL.createObjectURL(new Blob([JSON.stringify(payload)], { type: 'application/json' }));
        const a = document.createElement('a');
        a.href = url; a.download = 'terrain-sculpt.json';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    setStatus(text) {
        const status = this.root?.querySelector('.te-status');
        if (status) status.textContent = text;
    }

    dispose() {
        if (this.active) this.setActive(false);
        window.removeEventListener('keydown', this.onKeyDown, true);
        this.brush?.dispose();
        this.root?.replaceChildren();
    }
}

function smoothstep(a, b, value) {
    const t = Math.max(0, Math.min(1, (value - a) / (b - a)));
    return t * t * (3 - 2 * t);
}
