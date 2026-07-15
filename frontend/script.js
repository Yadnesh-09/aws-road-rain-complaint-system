/* =========================================================
   ROAD ALERT – CITIZEN WEBSITE
   File: frontend/script.js
   ========================================================= */

const API_URL =
    "https://v83zcowu1k.execute-api.ap-south-1.amazonaws.com/prod/complaints";


let selectedImageBase64 = "";
let selectedImageName = "";
let allComplaints = [];


/* =========================================================
   COMMON ELEMENTS
   ========================================================= */

const complaintForm =
    document.getElementById("complaintForm");

const imageInput =
    document.getElementById("complaint_image");

const imagePreview =
    document.getElementById("imagePreview");

const submitButton =
    document.getElementById("submitBtn");

const formMessage =
    document.getElementById("message");

const complaintsList =
    document.getElementById("complaintsList");


/* =========================================================
   SAFE TEXT
   Prevent HTML from being inserted through user input
   ========================================================= */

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


/* =========================================================
   DATE FORMATTER
   ========================================================= */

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


/* =========================================================
   IMAGE SELECTION AND PREVIEW
   ========================================================= */

imageInput.addEventListener("change", function () {
    const selectedFile = imageInput.files[0];

    if (!selectedFile) {
        selectedImageBase64 = "";
        selectedImageName = "";

        imagePreview.removeAttribute("src");
        imagePreview.style.display = "none";

        return;
    }

    const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/webp"
    ];

    if (!allowedTypes.includes(selectedFile.type)) {
        alert(
            "Only JPG, JPEG, PNG and WebP images are allowed."
        );

        imageInput.value = "";
        selectedImageBase64 = "";
        selectedImageName = "";

        imagePreview.removeAttribute("src");
        imagePreview.style.display = "none";

        return;
    }

    const maximumSize = 2 * 1024 * 1024;

    if (selectedFile.size > maximumSize) {
        alert("Image size must be less than 2 MB.");

        imageInput.value = "";
        selectedImageBase64 = "";
        selectedImageName = "";

        imagePreview.removeAttribute("src");
        imagePreview.style.display = "none";

        return;
    }

    selectedImageName = selectedFile.name;

    const reader = new FileReader();

    reader.onload = function (event) {
        selectedImageBase64 = event.target.result;

        imagePreview.src = selectedImageBase64;
        imagePreview.style.display = "block";
    };

    reader.onerror = function () {
        alert("Unable to read the selected image.");

        imageInput.value = "";
        selectedImageBase64 = "";
        selectedImageName = "";

        imagePreview.removeAttribute("src");
        imagePreview.style.display = "none";
    };

    reader.readAsDataURL(selectedFile);
});


/* =========================================================
   SUBMIT NEW COMPLAINT
   ========================================================= */

complaintForm.addEventListener(
    "submit",
    async function (event) {
        event.preventDefault();

        formMessage.className = "";
        formMessage.innerHTML = "";

        submitButton.disabled = true;
        submitButton.textContent = "Submitting complaint...";

        const complaintData = {
            full_name:
                document.getElementById("full_name")
                    .value
                    .trim(),

            phone:
                document.getElementById("phone")
                    .value
                    .trim(),

            email:
                document.getElementById("email")
                    .value
                    .trim(),

            complaint_type:
                document.getElementById("complaint_type")
                    .value,

            location:
                document.getElementById("location")
                    .value
                    .trim(),

            description:
                document.getElementById("description")
                    .value
                    .trim(),

            image_base64: selectedImageBase64,
            image_name: selectedImageName
        };

        if (!complaintData.image_base64) {
            formMessage.className = "error";
            formMessage.textContent =
                "Please upload an image of the road problem.";

            submitButton.disabled = false;
            submitButton.textContent = "Submit Complaint";

            return;
        }

        try {
            const response = await fetch(API_URL, {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify(complaintData)
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message ||
                    result.error ||
                    "Complaint submission failed."
                );
            }

            formMessage.className = "success";

            formMessage.innerHTML = `
                <strong>
                    ${safeText(
                        result.message ||
                        "Complaint registered successfully"
                    )}
                </strong>

                <br><br>

                Tracking ID:
                <strong>
                    ${safeText(result.tracking_id)}
                </strong>

                <br>

                Status:
                <strong>
                    ${safeText(result.status)}
                </strong>

                <br>

                Priority:
                <strong>
                    ${safeText(result.priority)}
                </strong>

                <br><br>

                <small>
                    Save your tracking ID. You will need it
                    to track the complaint later.
                </small>
            `;

            complaintForm.reset();

            selectedImageBase64 = "";
            selectedImageName = "";

            imagePreview.removeAttribute("src");
            imagePreview.style.display = "none";

            await loadComplaints();

        } catch (error) {
            formMessage.className = "error";

            formMessage.textContent =
                error.message ||
                "Unable to submit complaint.";

            console.error(error);

        } finally {
            submitButton.disabled = false;
            submitButton.textContent = "Submit Complaint";
        }
    }
);


/* =========================================================
   UPDATE DASHBOARD COUNTS
   ========================================================= */

function updateDashboardCounts(complaints) {
    const totalCount = complaints.length;

    const garbageCount = complaints.filter(
        complaint =>
            complaint.complaint_type ===
            "Garbage on roads"
    ).length;

    const potholeCount = complaints.filter(
        complaint =>
            complaint.complaint_type ===
            "Potholes"
    ).length;

    const trafficCount = complaints.filter(
        complaint =>
            complaint.complaint_type ===
            "Traffic"
    ).length;

    const streetlightCount = complaints.filter(
        complaint =>
            complaint.complaint_type ===
            "Street light problems"
    ).length;

    document.getElementById("totalCount").textContent =
        totalCount;

    document.getElementById("garbageCount").textContent =
        garbageCount;

    document.getElementById("potholeCount").textContent =
        potholeCount;

    document.getElementById("trafficCount").textContent =
        trafficCount;

    document.getElementById("streetlightCount").textContent =
        streetlightCount;
}


/* =========================================================
   LOAD COMPLAINTS
   ========================================================= */

async function loadComplaints() {
    complaintsList.innerHTML = `
        <p>Loading complaints...</p>
    `;

    try {
        const response = await fetch(API_URL, {
            method: "GET"
        });

        const complaints = await response.json();

        if (!response.ok) {
            throw new Error(
                complaints.message ||
                complaints.error ||
                "Unable to load complaints."
            );
        }

        if (!Array.isArray(complaints)) {
            throw new Error(
                "Invalid complaint data received from server."
            );
        }

        allComplaints = complaints;

        updateDashboardCounts(allComplaints);
        renderComplaints(allComplaints);

    } catch (error) {
        complaintsList.innerHTML = `
            <p class="error">
                ${safeText(
                    error.message ||
                    "Unable to load complaints."
                )}
            </p>
        `;

        console.error(error);
    }
}


/* =========================================================
   RENDER COMPLAINT CARDS
   ========================================================= */

function renderComplaints(complaints) {
    if (complaints.length === 0) {
        complaintsList.innerHTML = `
            <p>No complaints have been registered.</p>
        `;

        return;
    }

    complaintsList.innerHTML = "";

    complaints.forEach((complaint) => {
        const complaintCard =
            document.createElement("article");

        complaintCard.className = "complaint";

        const imageHTML = complaint.image_url
            ? `
                <img
                    class="small-img"
                    src="${safeText(complaint.image_url)}"
                    alt="Complaint evidence"
                    loading="lazy"
                >
            `
            : `
                <div class="small-img no-img">
                    No image
                </div>
            `;

        complaintCard.innerHTML = `
            <div class="complaint-top">

                <div>
                    <h3>
                        ${safeText(
                            complaint.complaint_type
                        )}
                    </h3>

                    <p>
                        <strong>Tracking ID:</strong>
                        ${safeText(
                            complaint.tracking_id
                        )}
                    </p>

                    <p>
                        <strong>Location:</strong>
                        ${safeText(complaint.location)}
                    </p>

                    <p>
                        <strong>Citizen:</strong>
                        ${safeText(
                            complaint.full_name
                        )}
                    </p>

                    <span class="badge">
                        ${safeText(complaint.status)}
                    </span>
                </div>

                ${imageHTML}

            </div>

            <button
                type="button"
                class="open-btn"
                onclick="openComplaintDetails(${Number(
                    complaint.id
                )})"
            >
                Open Details
            </button>
        `;

        complaintsList.appendChild(
            complaintCard
        );
    });
}


/* =========================================================
   OPEN COMPLAINT DETAILS MODAL
   ========================================================= */

function openComplaintDetails(complaintId) {
    const complaint = allComplaints.find(
        item =>
            Number(item.id) === Number(complaintId)
    );

    if (!complaint) {
        alert("Complaint details were not found.");
        return;
    }

    const detailsModal =
        document.getElementById("detailsModal");

    const modalBody =
        document.getElementById("modalBody");

    const imageHTML = complaint.image_url
        ? `
            <img
                class="modal-image"
                src="${safeText(
                    complaint.image_url
                )}"
                alt="Complaint evidence"
            >
        `
        : `
            <div class="modal-description">
                <strong>Complaint Image</strong>
                <p>No image was uploaded.</p>
            </div>
        `;

    modalBody.innerHTML = `
        <h2 class="modal-title">
            ${safeText(complaint.complaint_type)}
        </h2>

        <div class="modal-grid">

            <div class="detail-box">
                <strong>Tracking ID</strong>
                ${safeText(complaint.tracking_id)}
            </div>

            <div class="detail-box">
                <strong>Status</strong>
                ${safeText(complaint.status)}
            </div>

            <div class="detail-box">
                <strong>Priority</strong>
                ${safeText(complaint.priority)}
            </div>

            <div class="detail-box">
                <strong>Assigned Department</strong>
                ${safeText(
                    complaint.assigned_department
                )}
            </div>

            <div class="detail-box">
                <strong>Citizen Name</strong>
                ${safeText(complaint.full_name)}
            </div>

            <div class="detail-box">
                <strong>Phone Number</strong>
                ${safeText(complaint.phone)}
            </div>

            <div class="detail-box">
                <strong>Email Address</strong>
                ${safeText(complaint.email)}
            </div>

            <div class="detail-box">
                <strong>Submitted At</strong>
                ${safeText(
                    formatDate(complaint.created_at)
                )}
            </div>

        </div>

        <div class="modal-description">
            <strong>Problem Location</strong>

            <p>
                ${safeText(complaint.location)}
            </p>
        </div>

        <div class="modal-description">
            <strong>Problem Description</strong>

            <p>
                ${safeText(complaint.description)}
            </p>
        </div>

        <div class="modal-description">
            <strong>Administrator Remarks</strong>

            <p>
                ${safeText(complaint.admin_remarks)}
            </p>
        </div>

        ${imageHTML}
    `;

    detailsModal.style.display = "block";
    document.body.style.overflow = "hidden";
}


/* =========================================================
   CLOSE DETAILS MODAL
   ========================================================= */

function closeModal() {
    document.getElementById(
        "detailsModal"
    ).style.display = "none";

    document.body.style.overflow = "";
}


window.addEventListener(
    "click",
    function (event) {
        const modal =
            document.getElementById(
                "detailsModal"
            );

        if (event.target === modal) {
            closeModal();
        }
    }
);


window.addEventListener(
    "keydown",
    function (event) {
        if (event.key === "Escape") {
            closeModal();
        }
    }
);


/* =========================================================
   TRACK COMPLAINT
   ========================================================= */

async function trackComplaint() {
    const trackingInput =
        document.getElementById(
            "trackingIdInput"
        );

    const trackingMessage =
        document.getElementById(
            "trackingMessage"
        );

    const trackingResult =
        document.getElementById(
            "trackingResult"
        );

    const trackingId =
        trackingInput.value
            .trim()
            .toUpperCase();

    trackingResult.style.display = "none";
    trackingResult.innerHTML = "";

    if (!trackingId) {
        trackingMessage.className = "error";
        trackingMessage.textContent =
            "Please enter your tracking ID.";

        return;
    }

    trackingMessage.className = "";
    trackingMessage.textContent =
        "Searching for your complaint...";

    try {
        let complaints = allComplaints;

        if (
            !Array.isArray(complaints) ||
            complaints.length === 0
        ) {
            const response =
                await fetch(API_URL);

            complaints =
                await response.json();

            if (
                !response.ok ||
                !Array.isArray(complaints)
            ) {
                throw new Error(
                    "Unable to retrieve complaint information."
                );
            }

            allComplaints = complaints;
        }

        const complaint = complaints.find(
            item =>
                String(
                    item.tracking_id || ""
                ).toUpperCase() === trackingId
        );

        if (!complaint) {
            trackingMessage.className = "error";

            trackingMessage.textContent =
                "Complaint not found. Check the tracking ID and try again.";

            return;
        }

        const imageHTML = complaint.image_url
            ? `
                <img
                    class="tracking-image"
                    src="${safeText(
                        complaint.image_url
                    )}"
                    alt="Complaint evidence"
                >
            `
            : "";

        trackingResult.innerHTML = `
            <h3>
                ${safeText(
                    complaint.tracking_id
                )}
            </h3>

            <div class="tracking-result-grid">

                <div class="tracking-detail">
                    <span>Status</span>

                    <strong>
                        ${safeText(
                            complaint.status
                        )}
                    </strong>
                </div>

                <div class="tracking-detail">
                    <span>Priority</span>

                    <strong>
                        ${safeText(
                            complaint.priority
                        )}
                    </strong>
                </div>

                <div class="tracking-detail">
                    <span>Complaint Type</span>

                    <strong>
                        ${safeText(
                            complaint.complaint_type
                        )}
                    </strong>
                </div>

                <div class="tracking-detail">
                    <span>
                        Assigned Department
                    </span>

                    <strong>
                        ${safeText(
                            complaint.assigned_department
                        )}
                    </strong>
                </div>

                <div
                    class="
                        tracking-detail
                        tracking-description
                    "
                >
                    <span>Location</span>

                    <strong>
                        ${safeText(
                            complaint.location
                        )}
                    </strong>
                </div>

                <div
                    class="
                        tracking-detail
                        tracking-description
                    "
                >
                    <span>
                        Problem Description
                    </span>

                    <p>
                        ${safeText(
                            complaint.description
                        )}
                    </p>
                </div>

                <div
                    class="
                        tracking-detail
                        tracking-description
                    "
                >
                    <span>
                        Administrator Remarks
                    </span>

                    <p>
                        ${safeText(
                            complaint.admin_remarks
                        )}
                    </p>
                </div>

                <div class="tracking-detail">
                    <span>Submitted At</span>

                    <strong>
                        ${safeText(
                            formatDate(
                                complaint.created_at
                            )
                        )}
                    </strong>
                </div>

                <div class="tracking-detail">
                    <span>Last Updated</span>

                    <strong>
                        ${safeText(
                            formatDate(
                                complaint.updated_at
                            )
                        )}
                    </strong>
                </div>

                <div class="tracking-detail">
                    <span>Resolved At</span>

                    <strong>
                        ${safeText(
                            formatDate(
                                complaint.resolved_at
                            )
                        )}
                    </strong>
                </div>

            </div>

            ${imageHTML}
        `;

        trackingMessage.className =
            "success";

        trackingMessage.textContent =
            "Complaint found successfully.";

        trackingResult.style.display =
            "block";

    } catch (error) {
        trackingMessage.className =
            "error";

        trackingMessage.textContent =
            error.message ||
            "Unable to track complaint.";

        console.error(error);
    }
}


/* =========================================================
   TRACK USING ENTER KEY
   ========================================================= */

document
    .getElementById("trackingIdInput")
    .addEventListener(
        "keydown",
        function (event) {
            if (event.key === "Enter") {
                event.preventDefault();
                trackComplaint();
            }
        }
    );


/* =========================================================
   INITIAL PAGE LOAD
   ========================================================= */

loadComplaints();