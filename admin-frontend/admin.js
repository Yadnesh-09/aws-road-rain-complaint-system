const ADMIN_API_BASE =
    "https://u1opaknhsf.execute-api.ap-south-1.amazonaws.com/prod";

const COMPLAINTS_URL = `${ADMIN_API_BASE}/admin/complaints`;
const STATS_URL = `${ADMIN_API_BASE}/admin/stats`;

let adminKey = "";
let allAdminComplaints = [];
let selectedComplaint = null;

const loginSection = document.getElementById("loginSection");
const dashboardSection = document.getElementById("dashboardSection");
const loginMessage = document.getElementById("loginMessage");
const adminMessage = document.getElementById("adminMessage");
const updateMessage = document.getElementById("updateMessage");


function safeText(value) {
    if (
        value === null ||
        value === undefined ||
        value === ""
    ) {
        return "Not provided";
    }

    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}


function formatDate(value) {
    if (!value) {
        return "Not available";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return safeText(value);
    }

    return date.toLocaleString();
}


function setMessage(element, message, type = "") {
    element.textContent = message;
    element.className = `message ${type}`;
}


function getAdminHeaders() {
    return {
        "Content-Type": "application/json",
        "x-admin-key": adminKey
    };
}


async function adminRequest(url, options = {}) {
    const response = await fetch(url, {
        ...options,
        headers: {
            ...getAdminHeaders(),
            ...(options.headers || {})
        }
    });

    let result;

    try {
        result = await response.json();
    } catch {
        result = {
            message: "Invalid response received from server"
        };
    }

    if (!response.ok) {
        throw new Error(
            result.message ||
            result.error ||
            "Admin request failed"
        );
    }

    return result;
}


document
    .getElementById("adminLoginForm")
    .addEventListener("submit", async function (event) {
        event.preventDefault();

        const enteredKey =
            document.getElementById("adminKey").value.trim();

        if (!enteredKey) {
            setMessage(
                loginMessage,
                "Enter the administrator key.",
                "error"
            );
            return;
        }

        adminKey = enteredKey;

        setMessage(
            loginMessage,
            "Checking administrator access..."
        );

        try {
            await adminRequest(STATS_URL);

            sessionStorage.setItem(
                "roadAlertAdminKey",
                adminKey
            );

            loginSection.classList.add("hidden");
            dashboardSection.classList.remove("hidden");

            setMessage(loginMessage, "");

            await loadAdminDashboard();

        } catch (error) {
            adminKey = "";

            setMessage(
                loginMessage,
                error.message === "Unauthorized admin request"
                    ? "Incorrect administrator key."
                    : error.message,
                "error"
            );
        }
    });


async function loadAdminDashboard() {
    setMessage(
        adminMessage,
        "Refreshing dashboard data..."
    );

    try {
        await Promise.all([
            loadDashboardStats(),
            loadAdminComplaints()
        ]);

        setMessage(
            adminMessage,
            "Dashboard updated successfully.",
            "success"
        );

        setTimeout(() => {
            setMessage(adminMessage, "");
        }, 2500);

    } catch (error) {
        setMessage(
            adminMessage,
            error.message,
            "error"
        );

        if (error.message === "Unauthorized admin request") {
            adminLogout();
        }
    }
}


async function loadDashboardStats() {
    const stats = await adminRequest(STATS_URL);

    document.getElementById("totalComplaints").textContent =
        Number(stats.total_complaints || 0);

    document.getElementById("openComplaints").textContent =
        Number(stats.open_count || 0);

    document.getElementById("inProgressComplaints").textContent =
        Number(stats.in_progress_count || 0);

    document.getElementById("resolvedComplaints").textContent =
        Number(stats.resolved_count || 0);

    document.getElementById("criticalComplaints").textContent =
        Number(stats.critical_count || 0);

    document.getElementById("garbageComplaints").textContent =
        Number(stats.garbage_count || 0);

    document.getElementById("potholeComplaints").textContent =
        Number(stats.pothole_count || 0);

    document.getElementById("trafficComplaints").textContent =
        Number(stats.traffic_count || 0);

    document.getElementById("streetlightComplaints").textContent =
        Number(stats.streetlight_count || 0);
}


async function loadAdminComplaints() {
    const container =
        document.getElementById("complaintsContainer");

    container.innerHTML = `
        <div class="loading-box">
            Loading complaints...
        </div>
    `;

    const complaints =
        await adminRequest(COMPLAINTS_URL);

    if (!Array.isArray(complaints)) {
        throw new Error(
            "Invalid complaint data received from server"
        );
    }

    allAdminComplaints = complaints;

    applyComplaintFilters();
}


function applyComplaintFilters() {
    const searchValue =
        document
            .getElementById("searchInput")
            .value
            .trim()
            .toLowerCase();

    const statusValue =
        document.getElementById("statusFilter").value;

    const categoryValue =
        document.getElementById("categoryFilter").value;

    const priorityValue =
        document.getElementById("priorityFilter").value;

    const filteredComplaints =
        allAdminComplaints.filter((complaint) => {
            const searchableText = [
                complaint.tracking_id,
                complaint.full_name,
                complaint.phone,
                complaint.email,
                complaint.location,
                complaint.description,
                complaint.complaint_type
            ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();

            const matchesSearch =
                !searchValue ||
                searchableText.includes(searchValue);

            const matchesStatus =
                !statusValue ||
                complaint.status === statusValue;

            const matchesCategory =
                !categoryValue ||
                complaint.complaint_type === categoryValue;

            const matchesPriority =
                !priorityValue ||
                complaint.priority === priorityValue;

            return (
                matchesSearch &&
                matchesStatus &&
                matchesCategory &&
                matchesPriority
            );
        });

    renderAdminComplaints(filteredComplaints);
}


function renderAdminComplaints(complaints) {
    const container =
        document.getElementById("complaintsContainer");

    document.getElementById("resultCount").textContent =
        `${complaints.length} record${
            complaints.length === 1 ? "" : "s"
        }`;

    if (complaints.length === 0) {
        container.innerHTML = `
            <div class="empty-box">
                No complaints match the selected filters.
            </div>
        `;
        return;
    }

    container.innerHTML = "";

    complaints.forEach((complaint) => {
        const card = document.createElement("article");
        card.className = "complaint-admin-card";

        const imageHtml = complaint.image_url
            ? `
                <img
                    class="admin-card-image"
                    src="${safeText(complaint.image_url)}"
                    alt="Complaint evidence"
                >
            `
            : `
                <div class="admin-no-image">
                    No image
                </div>
            `;

        const statusClass = String(
            complaint.status || "OPEN"
        ).toLowerCase();

        const priorityClass = String(
            complaint.priority || "MEDIUM"
        ).toLowerCase();

        card.innerHTML = `
            ${imageHtml}

            <div class="admin-card-details">
                <h3>
                    ${safeText(
                        complaint.tracking_id ||
                        `Complaint ${complaint.id}`
                    )}
                </h3>

                <p>
                    <strong>Type:</strong>
                    ${safeText(complaint.complaint_type)}
                </p>

                <p>
                    <strong>Location:</strong>
                    ${safeText(complaint.location)}
                </p>

                <p>
                    <strong>Citizen:</strong>
                    ${safeText(complaint.full_name)}
                </p>

                <p>
                    <strong>Department:</strong>
                    ${safeText(
                        complaint.assigned_department
                    )}
                </p>

                <div class="badges-row">
                    <span
                        class="status-badge status-${statusClass}"
                    >
                        ${safeText(complaint.status)}
                    </span>

                    <span
                        class="priority-badge priority-${priorityClass}"
                    >
                        ${safeText(complaint.priority)}
                    </span>
                </div>
            </div>

            <button
                type="button"
                class="manage-button"
                onclick="openAdminComplaint(${complaint.id})"
            >
                Manage
            </button>
        `;

        container.appendChild(card);
    });
}


function openAdminComplaint(complaintId) {
    selectedComplaint =
        allAdminComplaints.find(
            (complaint) =>
                Number(complaint.id) === Number(complaintId)
        );

    if (!selectedComplaint) {
        setMessage(
            adminMessage,
            "Complaint record was not found.",
            "error"
        );
        return;
    }

    document.getElementById("selectedComplaintId").value =
        selectedComplaint.id;

    document.getElementById("modalTrackingId").textContent =
        selectedComplaint.tracking_id ||
        `Complaint ${selectedComplaint.id}`;

    document.getElementById("modalFullName").textContent =
        selectedComplaint.full_name || "Not provided";

    document.getElementById("modalPhone").textContent =
        selectedComplaint.phone || "Not provided";

    document.getElementById("modalEmail").textContent =
        selectedComplaint.email || "Not provided";

    document.getElementById("modalComplaintType").textContent =
        selectedComplaint.complaint_type || "Not provided";

    document.getElementById("modalLocation").textContent =
        selectedComplaint.location || "Not provided";

    document.getElementById("modalDescription").textContent =
        selectedComplaint.description || "Not provided";

    document.getElementById("modalCreatedAt").textContent =
        formatDate(selectedComplaint.created_at);

    document.getElementById("modalUpdatedAt").textContent =
        formatDate(selectedComplaint.updated_at);

    document.getElementById("updateStatus").value =
        selectedComplaint.status || "OPEN";

    document.getElementById("updatePriority").value =
        selectedComplaint.priority || "MEDIUM";

    document.getElementById("updateDepartment").value =
        selectedComplaint.assigned_department || "";

    document.getElementById("updateRemarks").value =
        selectedComplaint.admin_remarks || "";

    const complaintImage =
        document.getElementById("modalComplaintImage");

    const noImage =
        document.getElementById("modalNoImage");

    if (selectedComplaint.image_url) {
        complaintImage.src =
            selectedComplaint.image_url;

        complaintImage.classList.remove("hidden");
        noImage.classList.add("hidden");
    } else {
        complaintImage.removeAttribute("src");
        complaintImage.classList.add("hidden");
        noImage.classList.remove("hidden");
    }

    setMessage(updateMessage, "");

    document
        .getElementById("complaintModal")
        .classList.remove("hidden");

    document.body.style.overflow = "hidden";
}


function closeAdminModal() {
    document
        .getElementById("complaintModal")
        .classList.add("hidden");

    document.body.style.overflow = "";

    selectedComplaint = null;
    setMessage(updateMessage, "");
}


document
    .getElementById("updateComplaintForm")
    .addEventListener("submit", async function (event) {
        event.preventDefault();

        const complaintId =
            document.getElementById(
                "selectedComplaintId"
            ).value;

        const updateButton =
            document.getElementById(
                "updateComplaintButton"
            );

        const updateData = {
            status:
                document.getElementById(
                    "updateStatus"
                ).value,

            priority:
                document.getElementById(
                    "updatePriority"
                ).value,

            assigned_department:
                document.getElementById(
                    "updateDepartment"
                ).value,

            admin_remarks:
                document.getElementById(
                    "updateRemarks"
                ).value.trim()
        };

        updateButton.disabled = true;
        updateButton.textContent = "Saving update...";

        setMessage(
            updateMessage,
            "Updating complaint..."
        );

        try {
            const result = await adminRequest(
                `${COMPLAINTS_URL}/${complaintId}`,
                {
                    method: "PATCH",
                    body: JSON.stringify(updateData)
                }
            );

            setMessage(
                updateMessage,
                result.message ||
                "Complaint updated successfully.",
                "success"
            );

            await Promise.all([
                loadDashboardStats(),
                loadAdminComplaints()
            ]);

            setTimeout(() => {
                closeAdminModal();
            }, 1200);

        } catch (error) {
            setMessage(
                updateMessage,
                error.message,
                "error"
            );
        } finally {
            updateButton.disabled = false;
            updateButton.textContent =
                "Save Complaint Update";
        }
    });


function clearComplaintFilters() {
    document.getElementById("searchInput").value = "";
    document.getElementById("statusFilter").value = "";
    document.getElementById("categoryFilter").value = "";
    document.getElementById("priorityFilter").value = "";

    applyComplaintFilters();
}


function focusComplaints() {
    document
        .getElementById("complaintsSection")
        .scrollIntoView({
            behavior: "smooth"
        });
}


function showDashboard() {
    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
}


function adminLogout() {
    sessionStorage.removeItem("roadAlertAdminKey");

    adminKey = "";
    allAdminComplaints = [];
    selectedComplaint = null;

    document.getElementById("adminKey").value = "";

    dashboardSection.classList.add("hidden");
    loginSection.classList.remove("hidden");

    setMessage(
        loginMessage,
        "You have been logged out."
    );
}


window.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
        closeAdminModal();
    }
});


async function restoreAdminSession() {
    const savedKey =
        sessionStorage.getItem("roadAlertAdminKey");

    if (!savedKey) {
        return;
    }

    adminKey = savedKey;

    try {
        await adminRequest(STATS_URL);

        loginSection.classList.add("hidden");
        dashboardSection.classList.remove("hidden");

        await loadAdminDashboard();

    } catch {
        sessionStorage.removeItem(
            "roadAlertAdminKey"
        );

        adminKey = "";
    }
}


restoreAdminSession();