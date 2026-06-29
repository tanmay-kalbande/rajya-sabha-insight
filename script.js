/* ================================================================
   RAJYA SABHA INTELLIGENCE DASHBOARD — REIMAGINED SCRIPT
   3-Panel Layout · Member Directory · Search & Filter · Compact Charts
   All existing detail card functionality preserved.
   ================================================================ */

// ===== Party Color Palette (consistent across ALL charts) =====
const PARTY_COLORS = {
    'BJP':          '#e88a4d',
    'INC':          '#5a9ed6',
    'AITC':         '#55b87a',
    'DMK':          '#d45a5a',
    'BJD':          '#4ab89a',
    'IND':          '#9a9088',
    'SP':           '#e06565',
    'TDP':          '#ccc44e',
    'YSRCP':        '#8a6ac8',
    'NCP':          '#56b4d4',
    'BRS':          '#d468a0',
    'AIADMK':       '#88c44a',
    'JD(U)':        '#d4a24a',
    'JKNC':         '#7a8e9e',
    'RJD':          '#56c488',
    'JMM':          '#d48656',
    'AAP':          '#56b4a0',
    'CPI(M)':       '#c45656',
    'Shiv Sena':    '#d49456',
    'Others':       '#6a6058'
};

const WEALTH_SPECTRUM_COLORS = ['#d4a574', '#c08a5a', '#967252', '#74584a', '#52403a'];
const AGE_BAR_COLORS = ['#7a6a58', '#9a8468', '#c9956b', '#d4a574', '#b08456', '#7a6a58'];

// ===== State =====
let cachedData = null;
let currentSort = 'wealth';
let currentPartyFilter = null;
let currentSearchQuery = '';

// ===== Utility Functions =====

function titleCase(str) {
    const lower = ['of', 'and', 'the', 'in', 'at', 'to'];
    return str.toLowerCase().split(' ').map((w, i) =>
        (i > 0 && lower.includes(w)) ? w : w.charAt(0).toUpperCase() + w.slice(1)
    ).join(' ');
}

function formatCr(val) {
    const cr = Math.round(val / 1e7);
    return '₹' + cr.toLocaleString('en-IN') + ' Cr';
}

function shortName(name) {
    const clean = name.replace(/^(Sri |Dr\.? |Shri |Thiru\.? )/i, '').trim();
    const parts = clean.split(' ');
    if (parts.length <= 2) return parts.join(' ');
    return parts[0][0] + '. ' + parts.slice(-1)[0];
}

function getPartyColor(party) {
    return PARTY_COLORS[party] || PARTY_COLORS['Others'];
}

// ===== Animated Counter =====
function animateValue(el, target, opts = {}) {
    const { prefix = '', suffix = '', duration = 1300, decimals = 0 } = opts;
    const start = performance.now();
    function tick(now) {
        const t = Math.min((now - start) / duration, 1);
        const ease = 1 - Math.pow(1 - t, 3);
        let val = target * ease;
        val = decimals > 0 ? val.toFixed(decimals) : Math.round(val);
        el.textContent = prefix + Number(val).toLocaleString('en-IN') + suffix;
        if (t < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
}

// ===== Canvas Donut Chart =====
function drawDonut(canvasId, segments, colors, centerText, centerSub) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const parent = canvas.parentElement;
    const maxSize = Math.min(parent.clientHeight - 8, parent.clientWidth * 0.42, 130);
    const size = Math.max(maxSize, 70);

    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    canvas.style.width = size + 'px';
    canvas.style.height = size + 'px';

    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    const cx = size / 2, cy = size / 2;
    const outer = size / 2 - 2;
    const inner = outer * 0.58;
    const total = segments.reduce((s, d) => s + d.value, 0);
    const gapRad = 0.035;
    let angle = -Math.PI / 2;

    segments.forEach((seg, i) => {
        const sweep = (seg.value / total) * (Math.PI * 2 - gapRad * segments.length);
        ctx.beginPath();
        ctx.arc(cx, cy, outer, angle, angle + sweep);
        ctx.arc(cx, cy, inner, angle + sweep, angle, true);
        ctx.closePath();
        ctx.fillStyle = colors[i % colors.length];
        ctx.fill();
        angle += sweep + gapRad;
    });

    ctx.beginPath();
    ctx.arc(cx, cy, inner - 1, 0, Math.PI * 2);
    ctx.fillStyle = '#12100d';
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f0ede8';
    ctx.font = `700 ${size * 0.14}px Inter`;
    ctx.fillText(centerText, cx, centerSub ? cy - size * 0.04 : cy);
    if (centerSub) {
        ctx.fillStyle = '#8a8175';
        ctx.font = `500 ${size * 0.07}px Inter`;
        ctx.fillText(centerSub, cx, cy + size * 0.09);
    }
}

// Setup donut click detection
function setupDonutClick(canvasId, segments, colors, clickHandler) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    canvas.style.cursor = 'pointer';

    canvas.addEventListener('click', (e) => {
        const rect = canvas.getBoundingClientRect();
        const dx = e.clientX - rect.left - rect.width / 2;
        const dy = e.clientY - rect.top - rect.height / 2;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const outerR = rect.width / 2 - 2;
        const innerR = outerR * 0.58;

        if (dist < innerR || dist > outerR) return;

        let clickAngle = Math.atan2(dy, dx) + Math.PI / 2;
        if (clickAngle < 0) clickAngle += Math.PI * 2;

        const total = segments.reduce((s, d) => s + d.value, 0);
        const gapRad = 0.035;
        let cumAngle = 0;

        for (let i = 0; i < segments.length; i++) {
            const sweep = (segments[i].value / total) * (Math.PI * 2 - gapRad * segments.length);
            if (clickAngle >= cumAngle && clickAngle < cumAngle + sweep) {
                clickHandler(segments[i], i);
                return;
            }
            cumAngle += sweep + gapRad;
        }
    });
}

// ===== Detail Overlay System =====

function showDetail(html, accentColor) {
    const overlay = document.getElementById('detail-overlay');
    const content = document.getElementById('detailContent');
    const card = overlay.querySelector('.detail-card');

    content.innerHTML = html;
    card.style.setProperty('--detail-accent', accentColor || '#d4b896');
    overlay.classList.remove('detail-hidden');
}

function hideDetail() {
    document.getElementById('detail-overlay').classList.add('detail-hidden');
}

// Close handlers
document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('detailBackdrop').addEventListener('click', hideDetail);
    document.getElementById('detailClose').addEventListener('click', hideDetail);
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') hideDetail();
    });
});

// ===== Detail Card HTML Generators =====

window.openMpById = function(sno) {
    if (!cachedData) return;
    const mp = cachedData.find(d => d.sno === sno);
    if (mp) {
        showDetail(mpDetailHTML(mp), getPartyColor(mp.party));
    }
};

function mpDetailHTML(mp) {
    const sortedByWealth = [...cachedData].sort((a, b) => b.total_assets - a.total_assets);
    const wealthRank = sortedByWealth.findIndex(d => d.sno === mp.sno) + 1;

    const partyMps = cachedData.filter(d => d.party === mp.party);
    const partyAvg = partyMps.reduce((sum, d) => sum + d.total_assets, 0) / partyMps.length;

    const stateMps = cachedData.filter(d => d.state === mp.state);
    const stateAvg = stateMps.reduce((sum, d) => sum + d.total_assets, 0) / stateMps.length;

    const formattedTotalAssets = '₹' + Number(mp.total_assets).toLocaleString('en-IN');
    const formattedMovable = '₹' + Number(mp.movable_assets).toLocaleString('en-IN');
    const formattedImmovable = '₹' + Number(mp.immovable_assets).toLocaleString('en-IN');
    const panStatus = mp.pan_given === 'Y' ? '✓ PAN Declared' : '⚠ PAN Not Declared';

    const movPct = (mp.movable_assets / mp.total_assets * 100).toFixed(0);
    const immPct = (mp.immovable_assets / mp.total_assets * 100).toFixed(0);
    const color = getPartyColor(mp.party);

    return `
        <div class="detail-tag">◆ MP PROFILE</div>
        <div class="detail-title">${mp.name}</div>
        <div class="detail-meta">
            <span class="detail-chip clickable" style="border-color:${color}40;color:${color}" onclick="showDetail(partyDetailHTML('${mp.party}'), '${color}')">
                <span class="pdot" style="background:${color}"></span>${mp.party}
            </span>
            <span class="detail-chip clickable" onclick="showDetail(stateDetailHTML('${mp.state}'), '${color}')">${titleCase(mp.state)}</span>
            <span class="detail-chip">Age ${mp.age}</span>
            <span class="detail-chip">${mp.term}</span>
            <span class="detail-chip">${panStatus}</span>
        </div>
        <div class="detail-section" style="border:none;margin:0;padding-top:0">
            <h4>💰 Asset Breakdown</h4>
            <div class="detail-grid">
                <div class="detail-stat">
                    <span class="detail-stat-val">${formatCr(mp.movable_assets)}</span>
                    <span class="detail-stat-label">Movable Assets</span>
                    <span class="detail-stat-sub" style="font-size:0.48rem;color:var(--text-faint);display:block;margin-top:2px">${formattedMovable}</span>
                </div>
                <div class="detail-stat">
                    <span class="detail-stat-val">${formatCr(mp.immovable_assets)}</span>
                    <span class="detail-stat-label">Immovable Assets</span>
                    <span class="detail-stat-sub" style="font-size:0.48rem;color:var(--text-faint);display:block;margin-top:2px">${formattedImmovable}</span>
                </div>
                <div class="detail-stat highlight">
                    <span class="detail-stat-val">₹${mp.asset_summary.replace('Crore+', 'Cr').replace('+', '')}</span>
                    <span class="detail-stat-label">Total Assets</span>
                    <span class="detail-stat-sub" style="font-size:0.48rem;color:var(--text-faint);display:block;margin-top:2px">${formattedTotalAssets}</span>
                </div>
            </div>
            <div class="detail-bar-visual">
                <div class="detail-bar-seg" style="width:${movPct}%;background:#d4a574"></div>
                <div class="detail-bar-seg" style="width:${immPct}%;background:#74584a"></div>
            </div>
            <div class="detail-bar-legend">
                <span><span class="pdot" style="background:#d4a574"></span>Movable (${movPct}%)</span>
                <span><span class="pdot" style="background:#74584a"></span>Immovable (${immPct}%)</span>
            </div>
        </div>
        <div class="detail-section">
            <h4>📊 Context & Comparisons</h4>
            <div class="detail-grid">
                <div class="detail-stat">
                    <span class="detail-stat-val">#${wealthRank} <small>of 226</small></span>
                    <span class="detail-stat-label">Wealth Rank</span>
                </div>
                <div class="detail-stat">
                    <span class="detail-stat-val">${formatCr(partyAvg)}</span>
                    <span class="detail-stat-label">${mp.party} Average</span>
                </div>
                <div class="detail-stat">
                    <span class="detail-stat-val">${formatCr(stateAvg)}</span>
                    <span class="detail-stat-label">${titleCase(mp.state)} Average</span>
                </div>
            </div>
        </div>
        <div class="detail-section">
            <h4>⚖️ Criminal Record</h4>
            ${mp.has_criminal_cases ? `
                <div class="detail-grid" style="margin-bottom:10px">
                    <div class="detail-stat warn">
                        <span class="detail-stat-val">${mp.total_cases}</span>
                        <span class="detail-stat-label">Total Cases</span>
                    </div>
                    <div class="detail-stat ${mp.serious_cases > 0 ? 'danger' : ''}">
                        <span class="detail-stat-val">${mp.serious_cases}</span>
                        <span class="detail-stat-label">Serious Cases</span>
                    </div>
                    <div class="detail-stat">
                        <span class="detail-stat-val">${mp.other_cases}</span>
                        <span class="detail-stat-label">Other Cases</span>
                    </div>
                </div>
                ${mp.criminal_cases_details && mp.criminal_cases_details.length ? `
                    <div class="detail-cases-scroll" style="margin-top:10px;display:flex;flex-direction:column;gap:6px;max-height:190px;overflow-y:auto;padding-right:4px;">
                        ${mp.criminal_cases_details.map((c, idx) => {
                            let formatted = c;
                            formatted = formatted.replace(/(?:IPC|BNS|Other)?\s*Sections\s*-\s*([^,]*)/i, '<strong>Sections:</strong> $1');
                            formatted = formatted.replace(/Other Details\s*-\s*([^,]*)/i, '<strong>Details:</strong> $1');
                            formatted = formatted.replace(/Case No\.\s*-\s*([^,]*)/i, '<strong>Case No:</strong> $1');
                            formatted = formatted.replace(/Court\s*-\s*([^,]*)/i, '<strong>Court:</strong> $1');
                            formatted = formatted.replace(/FIR No\.\s*-\s*([^,]*)/i, '<strong>FIR:</strong> $1');
                            formatted = formatted.replace(/Charges Framed\s*-\s*([^,]*)/i, '<strong>Charges:</strong> $1');
                            formatted = formatted.replace(/Appeal Filed\s*-\s*([^,]*)/i, '<strong>Appeal:</strong> $1');
                            return `
                                <div style="background:rgba(184, 107, 90, 0.03);border:1px solid rgba(184, 107, 90, 0.1);border-radius:6px;padding:8px;font-size:10px;line-height:1.45;color:var(--text-dim);">
                                    ${formatted}
                                </div>
                            `;
                        }).join('')}
                    </div>
                ` : ''}
            ` : `<div class="detail-clean">✓ No criminal cases declared</div>`}
        </div>
    `;
}

function partyDetailHTML(partyName) {
    const data = cachedData;
    const mps = data.filter(mp => mp.party === partyName);
    const totalAssets = mps.reduce((s, mp) => s + mp.total_assets, 0);
    const avgAssets = mps.length ? totalAssets / mps.length : 0;
    const crimMPs = mps.filter(mp => mp.has_criminal_cases);
    const seriousMPs = mps.filter(mp => mp.serious_cases > 0);
    const topMPs = [...mps].sort((a, b) => b.total_assets - a.total_assets).slice(0, 5);
    const stateDist = {};
    mps.forEach(mp => stateDist[mp.state] = (stateDist[mp.state] || 0) + 1);
    const topStates = Object.entries(stateDist).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const color = getPartyColor(partyName);

    return `
        <div class="detail-tag">◆ PARTY PROFILE</div>
        <div class="detail-title" style="color:${color}">${partyName}</div>
        <div class="detail-grid">
            <div class="detail-stat">
                <span class="detail-stat-val">${mps.length}</span>
                <span class="detail-stat-label">Total MPs</span>
            </div>
            <div class="detail-stat highlight">
                <span class="detail-stat-val">${formatCr(totalAssets)}</span>
                <span class="detail-stat-label">Total Assets</span>
            </div>
            <div class="detail-stat">
                <span class="detail-stat-val">${formatCr(avgAssets)}</span>
                <span class="detail-stat-label">Avg per MP</span>
            </div>
        </div>
        <div class="detail-section">
            <h4>⚖️ Criminal Record</h4>
            <div class="detail-grid">
                <div class="detail-stat ${crimMPs.length > 0 ? 'warn' : ''}">
                    <span class="detail-stat-val">${crimMPs.length} <small>(${mps.length ? Math.round(crimMPs.length / mps.length * 100) : 0}%)</small></span>
                    <span class="detail-stat-label">With Criminal Cases</span>
                </div>
                <div class="detail-stat ${seriousMPs.length > 0 ? 'danger' : ''}">
                    <span class="detail-stat-val">${seriousMPs.length} <small>(${mps.length ? Math.round(seriousMPs.length / mps.length * 100) : 0}%)</small></span>
                    <span class="detail-stat-label">Serious Cases</span>
                </div>
            </div>
        </div>
        <div class="detail-section">
            <h4>💰 Wealthiest Members (Click to view profile)</h4>
            <div class="detail-list">
                ${topMPs.map((mp, i) => `
                    <div class="detail-list-item clickable" onclick="openMpById(${mp.sno})">
                        <span class="detail-rank">${i + 1}</span>
                        <span class="detail-list-name">${mp.name}</span>
                        <span class="detail-list-val">₹${mp.asset_summary.replace('Crore+', 'Cr')}</span>
                    </div>
                `).join('')}
            </div>
        </div>
        <div class="detail-section">
            <h4>📍 State Presence</h4>
            <div class="detail-list">
                ${topStates.map(([state, count]) => `
                    <div class="detail-list-item clickable" onclick="showDetail(stateDetailHTML('${state}'), '${color}')">
                        <span class="detail-list-name">${titleCase(state)}</span>
                        <span class="detail-list-val">${count} MP${count > 1 ? 's' : ''}</span>
                    </div>
                `).join('')}
            </div>
        </div>
    `;
}

function stateDetailHTML(stateRaw) {
    const data = cachedData;
    const mps = data.filter(mp => mp.state === stateRaw);
    const totalAssets = mps.reduce((s, mp) => s + mp.total_assets, 0);
    const avgAssets = mps.length ? totalAssets / mps.length : 0;
    const crimMPs = mps.filter(mp => mp.has_criminal_cases);
    const topMPs = [...mps].sort((a, b) => b.total_assets - a.total_assets).slice(0, 5);
    const partyDist = {};
    mps.forEach(mp => partyDist[mp.party] = (partyDist[mp.party] || 0) + 1);
    const sortedParties = Object.entries(partyDist).sort((a, b) => b[1] - a[1]);
    const dominant = sortedParties[0] ? sortedParties[0][0] : 'Others';
    const dominantColor = getPartyColor(dominant);

    return `
        <div class="detail-tag">◆ STATE PROFILE</div>
        <div class="detail-title">${titleCase(stateRaw)}</div>
        <div class="detail-grid">
            <div class="detail-stat">
                <span class="detail-stat-val">${mps.length}</span>
                <span class="detail-stat-label">Total MPs</span>
            </div>
            <div class="detail-stat highlight">
                <span class="detail-stat-val">${formatCr(totalAssets)}</span>
                <span class="detail-stat-label">Combined Wealth</span>
            </div>
            <div class="detail-stat">
                <span class="detail-stat-val">${formatCr(avgAssets)}</span>
                <span class="detail-stat-label">Avg per MP</span>
            </div>
        </div>
        <div class="detail-section">
            <h4>🏛️ Party Breakdown</h4>
            <div class="detail-list">
                ${sortedParties.map(([party, count]) => `
                    <div class="detail-list-item clickable" onclick="showDetail(partyDetailHTML('${party}'), '${getPartyColor(party)}')">
                        <span class="pdot" style="background:${getPartyColor(party)}"></span>
                        <span class="detail-list-name">${party}</span>
                        <span class="detail-list-val">${count} MP${count > 1 ? 's' : ''}</span>
                    </div>
                `).join('')}
            </div>
        </div>
        <div class="detail-section">
            <h4>⚖️ Criminal Record</h4>
            <div class="detail-stat ${crimMPs.length > 0 ? 'warn' : ''}" style="text-align:center">
                <span class="detail-stat-val">${crimMPs.length} <small>of ${mps.length} (${mps.length ? Math.round(crimMPs.length / mps.length * 100) : 0}%)</small></span>
                <span class="detail-stat-label">MPs with Criminal Cases</span>
            </div>
        </div>
        <div class="detail-section">
            <h4>💰 Top Members (Click to view profile)</h4>
            <div class="detail-list">
                ${topMPs.map((mp, i) => `
                    <div class="detail-list-item clickable" onclick="openMpById(${mp.sno})">
                        <span class="detail-rank">${i + 1}</span>
                        <span class="pdot" style="background:${getPartyColor(mp.party)}"></span>
                        <span class="detail-list-name">${mp.name} (${mp.party})</span>
                        <span class="detail-list-val">₹${mp.asset_summary.replace('Crore+', 'Cr')}</span>
                    </div>
                `).join('')}
            </div>
        </div>
    `;
}

function ageGroupDetailHTML(bucket) {
    const data = cachedData;
    const mps = data.filter(mp => mp.age >= bucket.min && mp.age <= bucket.max);
    const totalAssets = mps.reduce((s, mp) => s + mp.total_assets, 0);
    const avgAssets = mps.length ? totalAssets / mps.length : 0;
    const crimMPs = mps.filter(mp => mp.has_criminal_cases);
    const partyDist = {};
    mps.forEach(mp => partyDist[mp.party] = (partyDist[mp.party] || 0) + 1);
    const sortedParties = Object.entries(partyDist).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const topMPs = [...mps].sort((a, b) => b.total_assets - a.total_assets).slice(0, 4);

    return `
        <div class="detail-tag">◆ AGE GROUP</div>
        <div class="detail-title">${bucket.label} years</div>
        <div class="detail-grid">
            <div class="detail-stat">
                <span class="detail-stat-val">${mps.length} <small>(${Math.round(mps.length / data.length * 100)}%)</small></span>
                <span class="detail-stat-label">Total MPs</span>
            </div>
            <div class="detail-stat">
                <span class="detail-stat-val">${formatCr(avgAssets)}</span>
                <span class="detail-stat-label">Avg Assets</span>
            </div>
            <div class="detail-stat ${crimMPs.length > 0 ? 'warn' : ''}">
                <span class="detail-stat-val">${crimMPs.length} <small>(${mps.length ? Math.round(crimMPs.length / mps.length * 100) : 0}%)</small></span>
                <span class="detail-stat-label">Criminal Cases</span>
            </div>
        </div>
        <div class="detail-section">
            <h4>🏛️ Party Distribution</h4>
            <div class="detail-list">
                ${sortedParties.map(([party, count]) => `
                    <div class="detail-list-item clickable" onclick="showDetail(partyDetailHTML('${party}'), '${getPartyColor(party)}')">
                        <span class="pdot" style="background:${getPartyColor(party)}"></span>
                        <span class="detail-list-name">${party}</span>
                        <span class="detail-list-val">${count} MP${count > 1 ? 's' : ''}</span>
                    </div>
                `).join('')}
            </div>
        </div>
        <div class="detail-section">
            <h4>💰 Notable Members (Click to view profile)</h4>
            <div class="detail-list">
                ${topMPs.map((mp, i) => `
                    <div class="detail-list-item clickable" onclick="openMpById(${mp.sno})">
                        <span class="detail-rank">${i + 1}</span>
                        <span class="pdot" style="background:${getPartyColor(mp.party)}"></span>
                        <span class="detail-list-name">${mp.name} (${mp.party}), Age ${mp.age}</span>
                        <span class="detail-list-val">₹${mp.asset_summary.replace('Crore+', 'Cr')}</span>
                    </div>
                `).join('')}
            </div>
        </div>
    `;
}

function wealthBracketDetailHTML(bracket, bracketIndex) {
    const data = cachedData;
    const thresholds = [
        { min: 1e9, max: Infinity },
        { min: 1e8, max: 1e9 },
        { min: 5e7, max: 1e8 },
        { min: 1e7, max: 5e7 },
        { min: 0,   max: 1e7 }
    ];
    const t = thresholds[bracketIndex];
    const mps = data.filter(mp => mp.total_assets >= t.min && mp.total_assets < t.max);
    const crimMPs = mps.filter(mp => mp.has_criminal_cases);
    const partyDist = {};
    mps.forEach(mp => partyDist[mp.party] = (partyDist[mp.party] || 0) + 1);
    const sortedParties = Object.entries(partyDist).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const topMPs = [...mps].sort((a, b) => b.total_assets - a.total_assets).slice(0, 5);

    return `
        <div class="detail-tag">◆ WEALTH BRACKET</div>
        <div class="detail-title">${bracket.name}</div>
        <div class="detail-grid">
            <div class="detail-stat highlight">
                <span class="detail-stat-val">${mps.length} <small>(${Math.round(mps.length / data.length * 100)}%)</small></span>
                <span class="detail-stat-label">Total MPs</span>
            </div>
            <div class="detail-stat ${crimMPs.length > 0 ? 'warn' : ''}">
                <span class="detail-stat-val">${crimMPs.length} <small>(${mps.length ? Math.round(crimMPs.length / mps.length * 100) : 0}%)</small></span>
                <span class="detail-stat-label">Criminal Cases</span>
            </div>
        </div>
        <div class="detail-section">
            <h4>🏛️ Party Breakdown</h4>
            <div class="detail-list">
                ${sortedParties.map(([party, count]) => `
                    <div class="detail-list-item clickable" onclick="showDetail(partyDetailHTML('${party}'), '${getPartyColor(party)}')">
                        <span class="pdot" style="background:${getPartyColor(party)}"></span>
                        <span class="detail-list-name">${party}</span>
                        <span class="detail-list-val">${count} MP${count > 1 ? 's' : ''}</span>
                    </div>
                `).join('')}
            </div>
        </div>
        <div class="detail-section">
            <h4>💰 Members (Click to view profile)</h4>
            <div class="detail-list">
                ${topMPs.map((mp, i) => `
                    <div class="detail-list-item clickable" onclick="openMpById(${mp.sno})">
                        <span class="detail-rank">${i + 1}</span>
                        <span class="pdot" style="background:${getPartyColor(mp.party)}"></span>
                        <span class="detail-list-name">${mp.name} (${mp.party})</span>
                        <span class="detail-list-val">₹${mp.asset_summary.replace('Crore+', 'Cr')}</span>
                    </div>
                `).join('')}
            </div>
        </div>
    `;
}

function statCardDetailHTML(statType) {
    const data = cachedData;
    switch (statType) {
        case 'criminal': {
            const mps = data.filter(mp => mp.has_criminal_cases).sort((a, b) => b.total_cases - a.total_cases).slice(0, 10);
            return `
                <div class="detail-tag">◆ CRIMINAL CASES</div>
                <div class="detail-title">MPs with Most Criminal Cases</div>
                <div class="detail-list">
                    ${mps.map((mp, i) => `
                        <div class="detail-list-item clickable" onclick="openMpById(${mp.sno})">
                            <span class="detail-rank">${i + 1}</span>
                            <span class="pdot" style="background:${getPartyColor(mp.party)}"></span>
                            <span class="detail-list-name">${mp.name} (${mp.party})</span>
                            <span class="detail-list-val">${mp.total_cases} cases (${mp.serious_cases} serious)</span>
                        </div>
                    `).join('')}
                </div>
            `;
        }
        case 'serious': {
            const mps = data.filter(mp => mp.serious_cases > 0).sort((a, b) => b.serious_cases - a.serious_cases).slice(0, 10);
            return `
                <div class="detail-tag">◆ SERIOUS CASES</div>
                <div class="detail-title">MPs with Serious Criminal Cases</div>
                <div class="detail-list">
                    ${mps.map((mp, i) => `
                        <div class="detail-list-item clickable" onclick="openMpById(${mp.sno})">
                            <span class="detail-rank">${i + 1}</span>
                            <span class="pdot" style="background:${getPartyColor(mp.party)}"></span>
                            <span class="detail-list-name">${mp.name} (${mp.party}, ${titleCase(mp.state)})</span>
                            <span class="detail-list-val">${mp.serious_cases} serious</span>
                        </div>
                    `).join('')}
                </div>
            `;
        }
        case 'billionaires': {
            const mps = data.filter(mp => mp.total_assets >= 1e9).sort((a, b) => b.total_assets - a.total_assets);
            const partyDist = {};
            mps.forEach(mp => partyDist[mp.party] = (partyDist[mp.party] || 0) + 1);
            const sortedParties = Object.entries(partyDist).sort((a, b) => b[1] - a[1]);
            return `
                <div class="detail-tag">◆ BILLIONAIRE MPS</div>
                <div class="detail-title">${mps.length} MPs with ₹100Cr+ Assets</div>
                <div class="detail-section" style="border:none;margin:0;padding-top:0">
                    <h4>🏛️ By Party</h4>
                    <div class="detail-list">
                        ${sortedParties.map(([party, count]) => `
                            <div class="detail-list-item clickable" onclick="showDetail(partyDetailHTML('${party}'), '${getPartyColor(party)}')">
                                <span class="pdot" style="background:${getPartyColor(party)}"></span>
                                <span class="detail-list-name">${party}</span>
                                <span class="detail-list-val">${count} MP${count > 1 ? 's' : ''}</span>
                            </div>
                        `).join('')}
                    </div>
                </div>
                <div class="detail-section">
                    <h4>💰 Top Billionaires (Click to view profile)</h4>
                    <div class="detail-list">
                        ${mps.slice(0, 8).map((mp, i) => `
                            <div class="detail-list-item clickable" onclick="openMpById(${mp.sno})">
                                <span class="detail-rank">${i + 1}</span>
                                <span class="pdot" style="background:${getPartyColor(mp.party)}"></span>
                                <span class="detail-list-name">${mp.name} (${mp.party})</span>
                                <span class="detail-list-val">₹${mp.asset_summary.replace('Crore+', 'Cr')}</span>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
        }
        default: return '';
    }
}

// ===== Data Processing =====

function getPartyDist(data) {
    const counts = {};
    data.forEach(mp => counts[mp.party] = (counts[mp.party] || 0) + 1);
    const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    const top = sorted.slice(0, 10);
    const rest = sorted.slice(10).reduce((s, [, c]) => s + c, 0);
    if (rest > 0) top.push(['Others', rest]);
    return top.map(([name, value]) => ({ name, value }));
}

function getTopWealthy(data, n = 7) {
    return data.slice(0, n).map(mp => ({
        mp,
        name: shortName(mp.name),
        fullName: mp.name,
        party: mp.party,
        assets: mp.total_assets,
        label: mp.asset_summary.replace('Crore+', 'Cr').replace('+', '')
    }));
}

function getCriminalByParty(data) {
    const totals = {}, crims = {};
    data.forEach(mp => {
        totals[mp.party] = (totals[mp.party] || 0) + 1;
        if (mp.has_criminal_cases) crims[mp.party] = (crims[mp.party] || 0) + 1;
    });
    return Object.entries(totals)
        .filter(([, count]) => count >= 3)
        .map(([party, total]) => {
            const c = crims[party] || 0;
            return { party, total, criminal: c, pct: Math.round((c / total) * 100) };
        })
        .sort((a, b) => b.pct - a.pct)
        .slice(0, 8);
}

function getAgeDist(data) {
    return [
        { label: '25–40', min: 25, max: 40, count: 0 },
        { label: '41–50', min: 41, max: 50, count: 0 },
        { label: '51–60', min: 51, max: 60, count: 0 },
        { label: '61–70', min: 61, max: 70, count: 0 },
        { label: '71–80', min: 71, max: 80, count: 0 },
        { label: '80+',   min: 81, max: 999, count: 0 }
    ].map(b => {
        data.forEach(mp => { if (mp.age >= b.min && mp.age <= b.max) b.count++; });
        return b;
    });
}

function getWealthDist(data) {
    const buckets = [
        { label: '₹100 Cr+',    count: 0 },
        { label: '₹10–100 Cr',  count: 0 },
        { label: '₹5–10 Cr',    count: 0 },
        { label: '₹1–5 Cr',     count: 0 },
        { label: '< ₹1 Cr',     count: 0 }
    ];
    data.forEach(mp => {
        const cr = mp.total_assets / 1e7;
        if (cr >= 100)     buckets[0].count++;
        else if (cr >= 10) buckets[1].count++;
        else if (cr >= 5)  buckets[2].count++;
        else if (cr >= 1)  buckets[3].count++;
        else               buckets[4].count++;
    });
    return buckets;
}

function getStateAssets(data, n = 7) {
    const sums = {}, stateMPs = {};
    data.forEach(mp => {
        sums[mp.state] = (sums[mp.state] || 0) + mp.total_assets;
        if (!stateMPs[mp.state]) stateMPs[mp.state] = [];
        stateMPs[mp.state].push(mp);
    });
    return Object.entries(sums)
        .map(([state, assets]) => {
            const mps = stateMPs[state];
            const partyCounts = {};
            mps.forEach(mp => partyCounts[mp.party] = (partyCounts[mp.party] || 0) + 1);
            const dominant = Object.entries(partyCounts).sort((a, b) => b[1] - a[1])[0][0];
            return { state, stateDisplay: titleCase(state), assets, dominantParty: dominant };
        })
        .sort((a, b) => b.assets - a.assets)
        .slice(0, n);
}


// =====================================================
// ===== NEW: Member Directory & Sidebar Rendering =====
// =====================================================

function getFilteredSortedData() {
    let data = [...cachedData];

    // Party filter
    if (currentPartyFilter) {
        data = data.filter(mp => mp.party === currentPartyFilter);
    }

    // Search filter
    if (currentSearchQuery) {
        const q = currentSearchQuery.toLowerCase();
        data = data.filter(mp =>
            mp.name.toLowerCase().includes(q) ||
            mp.party.toLowerCase().includes(q) ||
            mp.state.toLowerCase().includes(q) ||
            titleCase(mp.state).toLowerCase().includes(q)
        );
    }

    // Sort
    switch (currentSort) {
        case 'wealth':
            data.sort((a, b) => b.total_assets - a.total_assets);
            break;
        case 'name':
            data.sort((a, b) => a.name.localeCompare(b.name));
            break;
        case 'cases':
            data.sort((a, b) => b.total_cases - a.total_cases || b.serious_cases - a.serious_cases);
            break;
        case 'age':
            data.sort((a, b) => b.age - a.age);
            break;
    }

    return data;
}

function renderMemberList() {
    const container = document.getElementById('memberList');
    const countEl = document.getElementById('memberCount');
    const data = getFilteredSortedData();

    countEl.textContent = `${data.length} of ${cachedData.length} members`;

    if (data.length === 0) {
        container.innerHTML = `
            <div class="no-results">
                <div class="no-results-icon">◈</div>
                <div>No members match your search</div>
            </div>
        `;
        return;
    }

    // Build all rows as a document fragment for performance
    const frag = document.createDocumentFragment();

    data.forEach((mp, idx) => {
        const row = document.createElement('div');
        row.className = 'member-row';
        row.setAttribute('data-sno', mp.sno);

        const color = getPartyColor(mp.party);
        const assetLabel = mp.asset_summary.replace('Crore+', 'Cr').replace('+', '');

        let badgeHTML;
        if (mp.serious_cases > 0) {
            badgeHTML = `<div class="member-badge danger">${mp.total_cases} cases · ${mp.serious_cases} serious</div>`;
        } else if (mp.has_criminal_cases) {
            badgeHTML = `<div class="member-badge warn">${mp.total_cases} case${mp.total_cases > 1 ? 's' : ''}</div>`;
        } else {
            badgeHTML = `<div class="member-badge clean">No cases</div>`;
        }

        row.innerHTML = `
            <div class="member-sno">${String(idx + 1).padStart(3, '0')}</div>
            <div class="member-dot" style="background:${color}"></div>
            <div class="member-info">
                <div class="member-name">${mp.name}</div>
                <div class="member-meta"><span class="party-tag" style="color:${color}">${mp.party}</span> · ${titleCase(mp.state)} · Age ${mp.age} · ${mp.term}</div>
            </div>
            <div class="member-wealth">₹${assetLabel}</div>
            ${badgeHTML}
        `;

        row.addEventListener('click', () => {
            showDetail(mpDetailHTML(mp), color);
        });

        frag.appendChild(row);
    });

    container.innerHTML = '';
    container.appendChild(frag);
    // Scroll to top on re-render
    container.scrollTop = 0;
}

function renderSidebarParties(data) {
    const container = document.getElementById('partyList');
    const counts = {};
    data.forEach(mp => counts[mp.party] = (counts[mp.party] || 0) + 1);
    const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    const maxCount = sorted.length > 0 ? sorted[0][1] : 1;

    container.innerHTML = '';

    // "All" option
    const allChip = document.createElement('div');
    allChip.className = 'party-chip' + (!currentPartyFilter ? ' active' : '');
    allChip.style.setProperty('--share', '100%');
    allChip.style.setProperty('--party-color', '#ffffff');
    allChip.innerHTML = `
        <span class="party-chip-swatch" style="background:#ffffff"></span>
        <span class="party-chip-name">All Parties</span>
        <span class="party-chip-count">${data.length}</span>
    `;
    allChip.addEventListener('click', () => {
        currentPartyFilter = null;
        renderMemberList();
        renderSidebarParties(cachedData);
    });
    container.appendChild(allChip);

    sorted.forEach(([party, count]) => {
        const chip = document.createElement('div');
        const color = getPartyColor(party);
        const sharePct = ((count / maxCount) * 100).toFixed(1);
        chip.className = 'party-chip' + (currentPartyFilter === party ? ' active' : '');
        chip.style.setProperty('--share', sharePct + '%');
        chip.style.setProperty('--party-color', color);
        chip.innerHTML = `
            <span class="party-chip-swatch" style="background:${color}"></span>
            <span class="party-chip-name">${party}</span>
            <span class="party-chip-count">${count}</span>
        `;
        chip.addEventListener('click', () => {
            currentPartyFilter = currentPartyFilter === party ? null : party;
            renderMemberList();
            renderSidebarParties(cachedData);
        });
        container.appendChild(chip);
    });
}

function setupSearch() {
    const input = document.getElementById('memberSearch');
    let debounceTimer;
    input.addEventListener('input', () => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
            currentSearchQuery = input.value.trim();
            renderMemberList();
        }, 150);
    });
}

function setupSortToggle() {
    const toggleContainer = document.getElementById('sortToggle');
    const buttons = toggleContainer.querySelectorAll('button');
    buttons.forEach(btn => {
        btn.addEventListener('click', () => {
            buttons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentSort = btn.getAttribute('data-sort');
            renderMemberList();
        });
    });
}

function setupResetFilters() {
    // Reset button removed from UI — no-op
}


// =====================================================
// ===== Header Stats =====
// =====================================================

function renderHeaderStats(data) {
    const totalMPs = data.length;
    const totalAssets = data.reduce((s, d) => s + d.total_assets, 0);
    const withCriminal = data.filter(d => d.has_criminal_cases).length;

    document.getElementById('hstat-mps').textContent = totalMPs;
    const wealthEl = document.getElementById('hstat-wealth');
    animateValue(wealthEl, Math.round(totalAssets / 1e7), { prefix: '₹', suffix: ' Cr', duration: 1500 });
    const casesEl = document.getElementById('hstat-cases');
    animateValue(casesEl, withCriminal, { suffix: ` (${Math.round(withCriminal/totalMPs*100)}%)`, duration: 1200 });
}


// =====================================================
// ===== Compact Stats (Right Panel) =====
// =====================================================

function renderCompactStats(data) {
    const container = document.getElementById('compactStats');
    const totalMPs = data.length;
    const withCriminal = data.filter(d => d.has_criminal_cases).length;
    const withSerious = data.filter(d => d.serious_cases > 0).length;
    const totalAssets = data.reduce((s, d) => s + d.total_assets, 0);
    const billionaires = data.filter(d => d.total_assets >= 1e9).length;

    const stats = [
        { icon: '⚖️', value: withCriminal, label: 'CRIMINAL CASES', sub: `${Math.round(withCriminal/totalMPs*100)}% of MPs`, accent: '#b86b5a', click: 'criminal' },
        { icon: '🔴', value: withSerious, label: 'SERIOUS CASES', sub: `${Math.round(withSerious/totalMPs*100)}% serious`, accent: '#8a4a3a', click: 'serious' },
        { icon: '💰', value: Math.round(totalAssets / 1e7), label: 'TOTAL WEALTH', sub: 'Combined ₹ Crores', accent: '#d4b896', click: null, prefix: '₹', suffix: ' Cr', fullWidth: true },
        { icon: '💎', value: billionaires, label: 'BILLIONAIRE MPS', sub: `₹100Cr+ assets`, accent: '#d4b074', click: 'billionaires' },
        { icon: '🏛️', value: totalMPs, label: 'TOTAL ANALYZED', sub: 'Sitting Members', accent: '#8a6a42', click: null },
    ];

    container.innerHTML = '';
    stats.forEach((s, i) => {
        const card = document.createElement('div');
        card.className = 'compact-stat' + (s.click ? ' clickable' : '') + (s.fullWidth ? ' full-width' : '');
        card.style.setProperty('--stat-accent', s.accent);
        card.innerHTML = `
            <span class="stat-icon">${s.icon}</span>
            <div class="stat-val" id="csv-${i}">0</div>
            <div class="stat-label">${s.label}</div>
            <div class="stat-sub">${s.sub}</div>
        `;
        if (s.click) {
            card.addEventListener('click', () => showDetail(statCardDetailHTML(s.click), s.accent));
        }
        container.appendChild(card);
        setTimeout(() => {
            animateValue(document.getElementById(`csv-${i}`), s.value, {
                prefix: s.prefix || '',
                suffix: s.suffix || '',
                duration: 1000
            });
        }, 200 + i * 100);
    });
}


// =====================================================
// ===== Compact Charts (Right Panel) =====
// =====================================================

function renderCompactPartyChart(data) {
    const dist = getPartyDist(data);
    const colors = dist.map(d => getPartyColor(d.name));

    requestAnimationFrame(() => {
        setTimeout(() => {
            drawDonut('canvasParty', dist, colors, data.length.toString(), 'MPs');
            setupDonutClick('canvasParty', dist, colors, (seg) => {
                showDetail(partyDetailHTML(seg.name), getPartyColor(seg.name));
            });
        }, 400);
    });

    const legend = document.getElementById('legendParty');
    legend.innerHTML = '';
    dist.forEach((d, i) => {
        const item = document.createElement('div');
        item.className = 'legend-item clickable';
        item.innerHTML = `
            <span class="legend-dot" style="background:${colors[i]}"></span>
            <span class="legend-name">${d.name}</span>
            <span class="legend-val">${d.value}</span>
        `;
        item.addEventListener('click', () => showDetail(partyDetailHTML(d.name), getPartyColor(d.name)));
        legend.appendChild(item);
    });
}

function renderCompactWealthChart(data) {
    const dist = getWealthDist(data);
    const segments = dist.map(d => ({ name: d.label, value: d.count }));

    requestAnimationFrame(() => {
        setTimeout(() => {
            drawDonut('canvasWealth', segments, WEALTH_SPECTRUM_COLORS, data.length.toString(), 'MPs');
            setupDonutClick('canvasWealth', segments, WEALTH_SPECTRUM_COLORS, (seg, idx) => {
                showDetail(wealthBracketDetailHTML(seg, idx), WEALTH_SPECTRUM_COLORS[idx]);
            });
        }, 600);
    });

    const legend = document.getElementById('legendWealth');
    legend.innerHTML = '';
    dist.forEach((d, i) => {
        const pct = Math.round((d.count / data.length) * 100);
        const item = document.createElement('div');
        item.className = 'legend-item clickable';
        item.innerHTML = `
            <span class="legend-dot" style="background:${WEALTH_SPECTRUM_COLORS[i]}"></span>
            <span class="legend-name">${d.label}</span>
            <span class="legend-val">${d.count} (${pct}%)</span>
        `;
        item.addEventListener('click', () => {
            const seg = { name: d.label, value: d.count };
            showDetail(wealthBracketDetailHTML(seg, i), WEALTH_SPECTRUM_COLORS[i]);
        });
        legend.appendChild(item);
    });
}

function renderCompactAgeChart(data) {
    const buckets = getAgeDist(data);
    const maxCount = Math.max(...buckets.map(b => b.count));
    const container = document.getElementById('bodyAge');
    const wrap = document.createElement('div');
    wrap.className = 'compact-age-wrap';

    buckets.forEach((b, i) => {
        const wPct = ((b.count / maxCount) * 100).toFixed(1);
        const row = document.createElement('div');
        row.className = 'age-bar-row clickable';
        row.innerHTML = `
            <span class="age-bar-label">${b.label}</span>
            <div class="age-bar-track"><div class="age-bar-fill" style="--w:${wPct}%;background:${AGE_BAR_COLORS[i]}"></div></div>
            <span class="age-bar-count">${b.count}</span>
        `;
        row.addEventListener('click', () => showDetail(ageGroupDetailHTML(b), '#d4b896'));
        wrap.appendChild(row);
    });
    container.innerHTML = '';
    container.appendChild(wrap);
}

function triggerBarAnimations() {
    setTimeout(() => {
        document.querySelectorAll('.age-bar-fill').forEach((el, i) => {
            setTimeout(() => el.classList.add('go'), i * 60);
        });
    }, 800);
}


// ===== Ticker =====
function renderTicker(data) {
    const richest = data[0];
    const poorest = data[data.length - 1];
    const totalAssets = data.reduce((s, d) => s + d.total_assets, 0);
    const crimCount = data.filter(d => d.has_criminal_cases).length;
    const gap = Math.round(data[0].total_assets / data[data.length - 1].total_assets);

    const facts = [
        `<strong>₹${richest.asset_summary.replace('Crore+', 'Cr')}</strong> — ${richest.name} (${richest.party}) is the wealthiest Rajya Sabha MP`,
        `<strong>${crimCount} MPs (31%)</strong> have declared criminal cases — nearly 1 in 3 lawmakers`,
        `<strong>${poorest.name}</strong> (${poorest.party}) declared just <strong>${poorest.asset_summary}</strong> — the lowest assets`,
        `<strong>4 MPs</strong> face attempt to murder charges under IPC Section 307`,
        `<strong>BRS</strong> leads with ₹1,841 Cr average assets per MP — 16× the overall average`,
        `Only <strong>15%</strong> of Rajya Sabha seats are held by women (34 out of ${data.length})`,
        `<strong>81%</strong> of MPs are graduates or above — 1 MP is "just literate"`,
        `<strong>${formatCr(totalAssets)}</strong> — total combined wealth of all ${data.length} sitting MPs`,
        `<strong>100%</strong> of BRS and CPI(M) MPs have declared criminal cases`,
        `<strong>Telangana</strong> MPs hold ₹8,310 Cr in combined wealth — from just 7 MPs`,
        `Wealth gap: richest MP is <strong>${gap.toLocaleString('en-IN')}×</strong> wealthier than the poorest`,
        `<strong>1 MP</strong> faces a murder charge under IPC Section 302`
    ];

    const track = document.getElementById('tickerTrack');
    const html = facts.map(f => `<span>${f}</span>`).join('<span class="ticker-sep">◈</span>');
    track.innerHTML = html + '<span class="ticker-sep">◈</span>' + html;
}


function renderCompactCriminalChart(data) {
    const withCriminal = data.filter(mp => mp.has_criminal_cases).length;
    const clean = data.length - withCriminal;

    const segments = [
        { name: 'Clean', value: clean },
        { name: 'Has Cases', value: withCriminal }
    ];
    const colors = ['#5e5f68', '#b86b5a'];

    requestAnimationFrame(() => {
        setTimeout(() => {
            drawDonut('canvasCriminal', segments, colors, withCriminal.toString(), 'Criminal');
            setupDonutClick('canvasCriminal', segments, colors, (seg, idx) => {
                showDetail(statCardDetailHTML(idx === 1 ? 'criminal' : 'serious'), colors[idx]);
            });
        }, 700);
    });

    const legend = document.getElementById('legendCriminal');
    legend.innerHTML = '';
    segments.forEach((d, i) => {
        const pct = Math.round((d.value / data.length) * 100);
        const item = document.createElement('div');
        item.className = 'legend-item clickable';
        item.innerHTML = `
            <span class="legend-dot" style="background:${colors[i]}"></span>
            <span class="legend-name">${d.name}</span>
            <span class="legend-val">${d.value} (${pct}%)</span>
        `;
        item.addEventListener('click', () => {
            showDetail(statCardDetailHTML(i === 1 ? 'criminal' : 'serious'), colors[i]);
        });
        legend.appendChild(item);
    });
}

function renderCriminalPartyChart(data) {
    const partyCounts = {};
    data.forEach(mp => {
        if (mp.has_criminal_cases) {
            partyCounts[mp.party] = (partyCounts[mp.party] || 0) + 1;
        }
    });

    const sorted = Object.entries(partyCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6);

    if (sorted.length === 0) return;

    const maxCount = sorted[0][1];
    const container = document.getElementById('bodyCriminalParty');
    const wrap = document.createElement('div');
    wrap.className = 'compact-age-wrap';

    sorted.forEach(([party, count]) => {
        const color = getPartyColor(party);
        const wPct = ((count / maxCount) * 100).toFixed(1);
        const row = document.createElement('div');
        row.className = 'age-bar-row clickable';
        row.innerHTML = `
            <span class="age-bar-label" style="text-align:left; width: 50px;">${party}</span>
            <div class="age-bar-track"><div class="age-bar-fill" style="--w:${wPct}%;background:${color}"></div></div>
            <span class="age-bar-count">${count}</span>
        `;
        row.addEventListener('click', () => showDetail(partyDetailHTML(party), color));
        wrap.appendChild(row);
    });

    container.innerHTML = '';
    container.appendChild(wrap);
}


// ===== Resize Handler =====
let resizeTimer;
function handleResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
        if (!cachedData) return;
        const pd = getPartyDist(cachedData);
        drawDonut('canvasParty', pd, pd.map(d => getPartyColor(d.name)), cachedData.length.toString(), 'MPs');
        const wd = getWealthDist(cachedData);
        drawDonut('canvasWealth', wd.map(d => ({ name: d.label, value: d.count })), WEALTH_SPECTRUM_COLORS, cachedData.length.toString(), 'MPs');
        
        const withCriminal = cachedData.filter(mp => mp.has_criminal_cases).length;
        const clean = cachedData.length - withCriminal;
        drawDonut('canvasCriminal', [{name:'Clean', value:clean}, {name:'Has Cases', value:withCriminal}], ['#5e5f68', '#b86b5a'], withCriminal.toString(), 'Criminal');
    }, 200);
}


// ===== Init =====
async function init() {
    try {
        const resp = await fetch('rajya_sabha_mps_data.json');
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const data = await resp.json();
        cachedData = data;

        // Header
        renderHeaderStats(data);

        // Sidebar
        renderSidebarParties(data);
        setupSearch();
        setupSortToggle();
        setupResetFilters();

        // Main: Member Directory
        renderMemberList();

        // Right Panel: Compact Stats & Charts
        renderCompactStats(data);
        renderCompactPartyChart(data);
        renderCompactWealthChart(data);
        renderCompactCriminalChart(data);
        renderCriminalPartyChart(data);
        renderCompactAgeChart(data);

        // Footer: Ticker
        renderTicker(data);

        // Animations
        triggerBarAnimations();

        // Resize
        window.addEventListener('resize', handleResize);

        console.log('%c◈ Rajya Sabha Intelligence Dashboard%c\n%d MPs loaded · 2-Panel Layout · Search & Filter', 'color:#d4b896;font-size:14px;font-weight:bold;', 'color:#8a8175;font-size:11px;', data.length);
    } catch (err) {
        console.error('Dashboard init failed:', err);
        document.getElementById('memberList').innerHTML = `
            <div style="padding:40px;color:#b86b5a;font-family:var(--mono);font-size:12px;text-align:center;width:100%">
                ⚠ Failed to load data. Please serve via a local HTTP server.<br>
                <span style="color:#8a8175;font-size:10px">Try: npx serve . — or use VS Code Live Server</span>
            </div>`;
    }
}

document.addEventListener('DOMContentLoaded', init);
