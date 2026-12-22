/**
 * Ambrand Bento: the studio's mosaic layout, used wherever a set of images is shown as tiles.
 * AmbrandBento.areas(n) returns one style string per tile with its place on the desktop grid
 * (--bt-d, 4 columns) and on the phone grid (--bt-m, 2 columns). Every count from 1 up fills
 * its rows completely, so there are never empty cells. Columns follow the page direction (RTL mirrors).
 * Markup: <ul class="bento"><li style="AREAS">…</li></ul>. Styles: "Bento" block in css/site.css.
 */
(function () {
    'use strict';
    // Tile = [column, row, column span, row span], listed in reading order.
    const WIDE = [
        [[1, 1, 2, 2], [3, 1, 1, 1], [4, 1, 1, 1], [3, 2, 2, 1]],
        [[1, 1, 1, 2], [2, 1, 2, 1], [4, 1, 1, 2], [2, 2, 1, 1], [3, 2, 1, 1]],
        [[1, 1, 1, 1], [2, 1, 1, 1], [3, 1, 2, 2], [1, 2, 2, 1]]
    ];
    const WIDE_ONLY = { 1: [[1, 1, 4, 2]], 2: [[1, 1, 2, 2], [3, 1, 2, 2]], 3: [[1, 1, 2, 2], [3, 1, 2, 1], [3, 2, 2, 1]] };
    const WIDE_END = { 1: [[1, 1, 4, 1]], 2: [[1, 1, 2, 1], [3, 1, 2, 1]], 3: [[1, 1, 1, 1], [2, 1, 2, 1], [4, 1, 1, 1]] };
    const PHONE = [
        [[1, 1, 2, 2]],
        [[1, 1, 1, 2], [2, 1, 1, 1], [2, 2, 1, 1]],
        [[1, 1, 2, 1]],
        [[1, 1, 1, 1], [2, 1, 1, 2], [1, 2, 1, 1]]
    ];
    const PHONE_END = { 1: [[1, 1, 2, 1]], 2: [[1, 1, 1, 1], [2, 1, 1, 1]] };

    function place(n, blocks, end) {
        const out = [];
        let row = 0;
        for (let i = 0; out.length < n; i++) {
            const left = n - out.length;
            const next = blocks[i % blocks.length];
            const block = next.length <= left ? next : end[left] || blocks.find((b) => b.length === left);
            block.forEach((t) => out.push([t[1] + row, t[0], t[3], t[2]]));
            row += Math.max.apply(null, block.map((t) => t[1] + t[3] - 1));
        }
        return out.map((t) => t[0] + '/' + t[1] + '/span ' + t[2] + '/span ' + t[3]);
    }

    function areas(n) {
        const wide = WIDE_ONLY[n] ? place(n, [WIDE_ONLY[n]], {}) : place(n, WIDE, WIDE_END);
        const phone = place(n, PHONE, PHONE_END);
        return wide.map((d, i) => '--bt-d:' + d + ';--bt-m:' + phone[i] + ';--bt-i:' + i);
    }
    window.AmbrandBento = { areas: areas };
})();
