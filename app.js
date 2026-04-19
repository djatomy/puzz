async function loadPuzzles() {
    const grid = document.getElementById('puzzle-grid');
    try {
        const response = await fetch('/api/puzzles');
        const puzzles = await response.json();
        
        if (puzzles.length === 0) {
            grid.innerHTML = '<div class="loading">No art pieces found.</div>';
            return;
        }

        grid.innerHTML = puzzles.map(p => `
            <div class="puzzle-card" onclick="window.location.href='play.html?id=${p.id}'">
                <div class="image-wrapper">
                    <img src="${p.image_path}" alt="${p.title}">
                </div>
                <div class="info">
                    <h3>${p.title}</h3>
                    <div class="meta">${p.description || 'Modern Art Challenge'}</div>
                </div>
            </div>
        `).join('');
    } catch (error) {
        grid.innerHTML = '<div class="loading">Could not connect to server.</div>';
    }
}

async function getPuzzleDetails(id) {
    try {
        const response = await fetch(`/api/puzzle/${id}`);
        return await response.json();
    } catch (error) {
        return null;
    }
}

async function sendCompletionMail(puzzleId, email) {
    const response = await fetch('/api/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ puzzle_id: puzzleId, email: email })
    });
    return await response.json();
}
