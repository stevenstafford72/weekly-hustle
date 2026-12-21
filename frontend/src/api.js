const API_URL =  import.meta.env.VITE_API_URL;



export async function createJob(job) {
 
    const response = await fetch(`${API_URL}/jobs`,  {
        method: 'POST',
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify(job)
    });
    if (!response.ok) {
        throw new Error(`Request failed: ${response.status}`)
    }
    return await response.json();
}

export async function  getJobs() {
    const response = await fetch(`${API_URL}/jobs`);
    
    if (!response.ok) {
        throw new Error(`Request failed: ${response.status}`)
    }
    return await response.json();
}

export async function deleteJob(id) {
    const response = await fetch(`${API_URL}/jobs/${id}`, {
        method: 'DELETE' });
    if (!response.ok) {
            throw new Error(`Request failed: ${response.status}`)
        }
        return await response.json();
}

export async function updateJob(id, job) {
    const response = await fetch(`${API_URL}/jobs/${id}`, {
        method: 'PUT',
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify(job)
    });
    if (!response.ok) {
            throw new Error(`Request failed: ${response.status}`)
        }
        return await response.json();
}

export async function createShift(shift) {
    const response = await fetch(`${API_URL}/shifts`, {
        method: 'POST',
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(shift)
    });
    
    if (!response.ok) {
        throw new Error(`Request failed: ${response.status}`)
    }
    return await response.json();
}

    export async function getShifts(start, end) {
        if (!start || !end) {
            throw new Error("Start and end dates are required");
        }
        const params = new URLSearchParams({ start, end });
        const response = await fetch(`${API_URL}/weekly-shifts?${params.toString()}`); 
        if (!response.ok) {
            throw new Error(`Request failed: ${response.status}`)
        }
        return await response.json();
    }

    export async function deleteShift(id) {
        const response = await fetch(`${API_URL}/shifts/${id}`, {
            method: 'DELETE'
        }); 
        if (!response.ok) {
            throw new Error(`Request failed: ${response.status}`)
        }
        return await response.json();
    }

// Planned and made earnings for a week (shape: see earnings.js). The backend
// endpoint does not exist yet (#64), so nothing calls this until it does.
export async function getWeeklySummary(start, end) {
    if (!start || !end) {
        throw new Error("Start and end dates are required");
    }
    const params = new URLSearchParams({ start, end });
    const response = await fetch(`${API_URL}/weekly-summary?${params.toString()}`);
    if (!response.ok) {
        throw new Error(`Request failed: ${response.status}`)
    }
    return await response.json();
}

// Events: blocked time with a title, date, start time and length (no money).
export async function getEvents(start, end) {
    if (!start || !end) {
        throw new Error("Start and end dates are required");
    }
    const params = new URLSearchParams({ start, end });
    const response = await fetch(`${API_URL}/events?${params.toString()}`);
    if (!response.ok) {
        throw new Error(`Request failed: ${response.status}`)
    }
    return await response.json();
}

export async function createEvent(event) {
    const response = await fetch(`${API_URL}/events`, {
        method: 'POST',
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(event)
    });
    if (!response.ok) {
        throw new Error(`Request failed: ${response.status}`)
    }
    return await response.json();
}

export async function updateEvent(id, event) {
    const response = await fetch(`${API_URL}/events/${id}`, {
        method: 'PUT',
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(event)
    });
    if (!response.ok) {
        throw new Error(`Request failed: ${response.status}`)
    }
    return await response.json();
}

export async function deleteEvent(id) {
    const response = await fetch(`${API_URL}/events/${id}`, { method: 'DELETE' });
    if (!response.ok) {
        throw new Error(`Request failed: ${response.status}`)
    }
    return await response.json();
}

// The shift whose hours to suggest when planning `before` ("YYYY-MM-DD") for a
// job: { shift_date, start_time, end_time, planned_minutes }, or null if there
// is no history.
export async function getLastShift(jobId, before) {
    const params = new URLSearchParams({ before });
    const response = await fetch(`${API_URL}/jobs/${jobId}/last-shift?${params.toString()}`);
    if (!response.ok) {
        throw new Error(`Request failed: ${response.status}`)
    }
    return await response.json();
}
