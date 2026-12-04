/**
 * PADURA LIVE - ADMINISTRATOR DASHBOARD CONTROLLER
 * Full Management Suite: Overview Analytics, Broadcast Management,
 * Student Management, Bulk CSV/XLSX Import, Parent Management, and Audit Logs.
 */

document.addEventListener("DOMContentLoaded", async () => {
  // 1. Enforce Admin Authentication
  const profile = await window.PaduraAuth.requireAuth(["admin"]);
  if (!profile) return;

  const client = window.getSupabaseClient();

  // Navigation Tabs Switching
  const navItems = document.querySelectorAll(".admin-sidebar .nav-item");
  const tabPanes = document.querySelectorAll(".tab-pane");

  navItems.forEach((item) => {
    item.addEventListener("click", (e) => {
      e.preventDefault();
      const targetTab = item.getAttribute("data-tab");

      navItems.forEach((n) => n.classList.remove("active"));
      tabPanes.forEach((p) => p.classList.add("hidden"));

      item.classList.add("active");
      const activePane = document.getElementById(`tab-${targetTab}`);
      if (activePane) activePane.classList.remove("hidden");

      // Load specific tab data on demand
      if (targetTab === "overview") loadOverviewStats();
      if (targetTab === "broadcasts") loadBroadcasts();
      if (targetTab === "students") loadStudents();
      if (targetTab === "parents") loadParents();
      if (targetTab === "logs") loadAuditLogs();
    });
  });

  // ============================================================================
  // TAB 1: OVERVIEW ANALYTICS & RECENT ACTIVITY
  // ============================================================================
  async function loadOverviewStats() {
    try {
      // 1. Fetch total counts
      const { count: studentCount } = await client.from("students").select("*", { count: "exact", head: true });
      const { count: parentCount } = await client.from("parents").select("*", { count: "exact", head: true });
      const { count: adminCount } = await client.from("profiles").select("*", { count: "exact", head: true }).eq("role", "admin");
      const { count: activeCount } = await client.from("profiles").select("*", { count: "exact", head: true }).eq("status", "active");
      const { count: inactiveCount } = await client.from("profiles").select("*", { count: "exact", head: true }).eq("status", "inactive");

      // Update counters in UI
      const setVal = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = val ?? 0;
      };

      setVal("stat-total-students", studentCount);
      setVal("stat-total-parents", parentCount);
      setVal("stat-total-admins", adminCount);
      setVal("stat-active-accounts", activeCount);
      setVal("stat-inactive-accounts", inactiveCount);

      // 2. Fetch current live broadcast
      const { data: liveStream } = await client
        .from("broadcasts")
        .select("title, status, is_published, event_date")
        .eq("status", "live")
        .maybeSingle();

      const liveCardVal = document.getElementById("stat-live-broadcast-val");
      const liveCardSub = document.getElementById("stat-live-broadcast-sub");
      if (liveCardVal && liveCardSub) {
        if (liveStream) {
          liveCardVal.textContent = "ONLINE NOW";
          liveCardVal.style.color = "var(--live-red)";
          liveCardSub.textContent = `${liveStream.title} (${liveStream.is_published ? "Published" : "Unpublished"})`;
        } else {
          liveCardVal.textContent = "OFFLINE";
          liveCardVal.style.color = "var(--text-dim)";
          liveCardSub.textContent = "No active livestream broadcast";
        }
      }

      // 3. Fetch recent login logs
      const { data: recentLogins } = await client
        .from("login_logs")
        .select("*")
        .order("timestamp", { ascending: false })
        .limit(6);

      const loginTableBody = document.getElementById("overview-recent-logins");
      if (loginTableBody) {
        if (!recentLogins || recentLogins.length === 0) {
          loginTableBody.innerHTML = `<tr><td colspan="4" class="text-center" style="color:var(--text-dim);">No login activity recorded.</td></tr>`;
        } else {
          loginTableBody.innerHTML = recentLogins
            .map(
              (l) => `
            <tr>
              <td><strong>${escapeHtml(l.username)}</strong></td>
              <td>
                <span class="badge ${l.status === "success" ? "badge-active" : "badge-inactive"}">
                  ${l.status.toUpperCase()}
                </span>
              </td>
              <td class="mono">${window.formatDateTime(l.timestamp)}</td>
              <td class="mono" style="font-size:0.75rem; color:var(--text-dim);">${escapeHtml(l.ip_address || "Web Client")}</td>
            </tr>
          `
            )
            .join("");
        }
      }

      // 4. Fetch recent admin audit logs
      const { data: recentAdminLogs } = await client
        .from("admin_logs")
        .select("*")
        .order("timestamp", { ascending: false })
        .limit(6);

      const adminTableBody = document.getElementById("overview-recent-admin-logs");
      if (adminTableBody) {
        if (!recentAdminLogs || recentAdminLogs.length === 0) {
          adminTableBody.innerHTML = `<tr><td colspan="3" class="text-center" style="color:var(--text-dim);">No administrative activity recorded.</td></tr>`;
        } else {
          adminTableBody.innerHTML = recentAdminLogs
            .map(
              (al) => `
            <tr>
              <td><span class="badge badge-upcoming mono">${escapeHtml(al.action)}</span></td>
              <td style="font-size:0.8rem; color:var(--text-muted);">${escapeHtml(JSON.stringify(al.details))}</td>
              <td class="mono">${window.formatDateTime(al.timestamp)}</td>
            </tr>
          `
            )
            .join("");
        }
      }
    } catch (err) {
      console.warn("Error loading overview stats:", err);
    }
  }

  // ============================================================================
  // TAB 2: BROADCAST MANAGEMENT
  // ============================================================================
  let allBroadcasts = [];

  async function loadBroadcasts() {
    try {
      const { data, error } = await client
        .from("broadcasts")
        .select("*")
        .order("event_date", { ascending: false });

      if (error) throw error;
      allBroadcasts = data || [];
      renderBroadcastsTable(allBroadcasts);
    } catch (err) {
      window.showToast("Failed to load broadcasts: " + err.message, "error");
    }
  }

  function renderBroadcastsTable(list) {
    const tbody = document.getElementById("broadcasts-table-body");
    if (!tbody) return;

    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center" style="padding: 2rem; color:var(--text-dim);">No broadcasts created yet. Click "Add Live Stream" above.</td></tr>`;
      return;
    }

    tbody.innerHTML = list
      .map(
        (b) => `
      <tr>
        <td>
          <div style="font-weight:700;">${escapeHtml(b.title)}</div>
          <div style="font-size:0.75rem; color:var(--text-dim);">${escapeHtml(b.description || "No description")}</div>
        </td>
        <td class="mono">
          <span style="color:#A78BFA;">${b.youtube_video_id}</span>
        </td>
        <td>
          <span class="badge ${
            b.status === "live" ? "badge-live" : b.status === "upcoming" ? "badge-upcoming" : "badge-ended"
          }">
            ${b.status === "live" ? '<span class="pulse-dot"></span>' : ""}${b.status.toUpperCase()}
          </span>
        </td>
        <td>
          <span class="badge ${b.is_published ? "badge-active" : "badge-inactive"}">
            ${b.is_published ? "PUBLISHED" : "DRAFT"}
          </span>
        </td>
        <td class="mono">${window.formatDateTime(b.event_date)}</td>
        <td>
          <div class="action-btns">
            ${
              b.status !== "live"
                ? `<button class="btn btn-sm btn-primary" onclick="setBroadcastLiveStatus('${b.id}', 'live')" title="Go Live">▶ Live</button>`
                : `<button class="btn btn-sm btn-danger" onclick="setBroadcastLiveStatus('${b.id}', 'ended')" title="End Live Stream">⏹ End</button>`
            }
            <button class="btn btn-sm btn-secondary" onclick="togglePublishBroadcast('${b.id}', ${!b.is_published})">
              ${b.is_published ? "Unpublish" : "Publish"}
            </button>
            <button class="btn btn-sm btn-secondary" onclick="openEditBroadcastModal('${b.id}')">Edit</button>
            <button class="btn btn-sm btn-danger" onclick="deleteBroadcast('${b.id}')">Del</button>
          </div>
        </td>
      </tr>
    `
      )
      .join("");
  }

  // Live Stream URL Validation on input
  const youtubeUrlInput = document.getElementById("broadcast-yt-url");
  const extractedIdPreview = document.getElementById("broadcast-extracted-id-preview");

  if (youtubeUrlInput && extractedIdPreview) {
    youtubeUrlInput.addEventListener("input", () => {
      const vidId = window.extractYouTubeVideoId(youtubeUrlInput.value);
      if (vidId) {
        extractedIdPreview.innerHTML = `✓ Valid YouTube Video ID: <strong style="color:#A78BFA;">${vidId}</strong>`;
        extractedIdPreview.style.color = "var(--success)";
      } else if (youtubeUrlInput.value.trim().length > 0) {
        extractedIdPreview.innerHTML = `✗ Invalid YouTube URL or Video ID.`;
        extractedIdPreview.style.color = "var(--live-red)";
      } else {
        extractedIdPreview.innerHTML = "";
      }
    });
  }

  // Save / Add Broadcast Form
  const broadcastForm = document.getElementById("broadcast-form");
  if (broadcastForm) {
    broadcastForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const broadcastId = document.getElementById("broadcast-id-input").value;
      const title = document.getElementById("broadcast-title").value.trim();
      const description = document.getElementById("broadcast-desc").value.trim();
      const ytUrl = document.getElementById("broadcast-yt-url").value.trim();
      const eventDate = document.getElementById("broadcast-date").value;
      const status = document.getElementById("broadcast-status-select").value;
      const isPublished = document.getElementById("broadcast-publish-toggle").checked;
      const accessType = document.getElementById("broadcast-access-type").value;
      const academicYearsSelected = Array.from(
        document.querySelectorAll('input[name="access_years"]:checked')
      ).map((el) => parseInt(el.value, 10));

      const videoId = window.extractYouTubeVideoId(ytUrl);
      if (!videoId) {
        window.showToast("Please enter a valid YouTube Live Stream URL or Video ID.", "error");
        return;
      }

      try {
        const payload = {
          title,
          description,
          youtube_url: ytUrl,
          youtube_video_id: videoId,
          event_date: eventDate ? new Date(eventDate).toISOString() : new Date().toISOString(),
          status,
          is_published: isPublished,
          access_type: accessType,
          created_by: profile.id,
        };

        if (broadcastId) {
          // Update
          const { error } = await client.from("broadcasts").update(payload).eq("id", broadcastId);
          if (error) throw error;
          window.showToast("Broadcast updated successfully!", "success");
        } else {
          // Insert
          const { data: newBroadcast, error } = await client
            .from("broadcasts")
            .insert(payload)
            .select()
            .single();
          if (error) throw error;

          // If restricted to specific academic years, insert access records
          if (accessType === "academic_year" && academicYearsSelected.length > 0) {
            const accessRows = academicYearsSelected.map((year) => ({
              broadcast_id: newBroadcast.id,
              academic_year: year,
            }));
            await client.from("broadcast_access").insert(accessRows);
          }

          window.showToast("Live stream added successfully!", "success");
        }

        // Close modal and reload
        closeModal("modal-broadcast");
        broadcastForm.reset();
        extractedIdPreview.innerHTML = "";
        await loadBroadcasts();
      } catch (err) {
        window.showToast(err.message, "error");
      }
    });
  }

  // Global window functions for broadcast row actions
  window.setBroadcastLiveStatus = async (id, status) => {
    try {
      // If setting to live, first ensure no other stream is marked live
      if (status === "live") {
        await client.from("broadcasts").update({ status: "ended" }).eq("status", "live");
      }
      const { error } = await client.from("broadcasts").update({ status }).eq("id", id);
      if (error) throw error;
      window.showToast(`Broadcast status changed to ${status.toUpperCase()}`, "success");
      await loadBroadcasts();
    } catch (err) {
      window.showToast(err.message, "error");
    }
  };

  window.togglePublishBroadcast = async (id, isPublished) => {
    try {
      const { error } = await client.from("broadcasts").update({ is_published: isPublished }).eq("id", id);
      if (error) throw error;
      window.showToast(`Broadcast ${isPublished ? "published" : "unpublished"}!`, "success");
      await loadBroadcasts();
    } catch (err) {
      window.showToast(err.message, "error");
    }
  };

  window.deleteBroadcast = async (id) => {
    if (!confirm("Are you sure you want to permanently delete this broadcast?")) return;
    try {
      const { error } = await client.from("broadcasts").delete().eq("id", id);
      if (error) throw error;
      window.showToast("Broadcast deleted.", "success");
      await loadBroadcasts();
    } catch (err) {
      window.showToast(err.message, "error");
    }
  };

  window.openEditBroadcastModal = (id) => {
    const item = allBroadcasts.find((b) => b.id === id);
    if (!item) return;

    document.getElementById("modal-broadcast-title").textContent = "Edit Live Stream Broadcast";
    document.getElementById("broadcast-id-input").value = item.id;
    document.getElementById("broadcast-title").value = item.title;
    document.getElementById("broadcast-desc").value = item.description || "";
    document.getElementById("broadcast-yt-url").value = item.youtube_url;
    document.getElementById("broadcast-status-select").value = item.status;
    document.getElementById("broadcast-publish-toggle").checked = item.is_published;
    document.getElementById("broadcast-access-type").value = item.access_type;

    if (item.event_date) {
      const localIso = new Date(item.event_date).toISOString().slice(0, 16);
      document.getElementById("broadcast-date").value = localIso;
    }

    openModal("modal-broadcast");
  };

  // ============================================================================
  // TAB 3: STUDENT MANAGEMENT (REGISTERED + PENDING ROSTER)
  // ============================================================================
  let allStudents = [];

  async function loadStudents() {
    try {
      const [
        { data: registeredData, error: regError },
        { data: pendingRoster, error: rosterError },
      ] = await Promise.all([
        client
          .from("students")
          .select(`
            id,
            student_number,
            academic_year,
            profiles (
              username,
              full_name,
              status,
              created_at
            )
          `)
          .order("student_number", { ascending: true }),
        client
          .from("student_roster")
          .select("student_number, full_name, academic_year, is_registered, created_at")
          .eq("is_registered", false)
          .order("student_number", { ascending: true }),
      ]);

      if (regError) throw regError;
      if (rosterError) throw rosterError;

      const registeredList = (registeredData || []).map((s) => ({
        id: s.id,
        isRegistered: true,
        student_number: s.student_number,
        academic_year: s.academic_year,
        username: s.profiles?.username || "N/A",
        full_name: s.profiles?.full_name || "N/A",
        status: s.profiles?.status || "active",
        created_at: s.profiles?.created_at,
      }));

      const registeredNumbers = new Set(registeredList.map((s) => s.student_number));

      const pendingList = (pendingRoster || [])
        .filter((r) => !registeredNumbers.has(r.student_number))
        .map((r) => ({
          id: null,
          isRegistered: false,
          student_number: r.student_number,
          academic_year: r.academic_year,
          username: "",
          full_name: r.full_name,
          status: "pending",
          created_at: r.created_at,
        }));

      allStudents = [...registeredList, ...pendingList].sort((a, b) =>
        a.student_number.localeCompare(b.student_number)
      );

      filterStudents();
    } catch (err) {
      window.showToast("Failed to load students: " + err.message, "error");
    }
  }

  function renderStudentsTable(list) {
    const tbody = document.getElementById("students-table-body");
    if (!tbody) return;

    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center" style="padding: 2rem; color:var(--text-dim);">No students found.</td></tr>`;
      return;
    }

    tbody.innerHTML = list
      .map((s) => {
        if (!s.isRegistered) {
          return `
            <tr>
              <td class="mono" style="font-weight:700; color:#A78BFA;">${escapeHtml(s.student_number)}</td>
              <td><strong>${escapeHtml(s.full_name)}</strong></td>
              <td style="font-size:0.8rem; color:var(--text-dim); font-style:italic;">Awaiting registration</td>
              <td class="mono">Year ${escapeHtml(s.academic_year)}</td>
              <td>
                <span class="badge badge-upcoming">PENDING</span>
              </td>
              <td>
                <div class="action-btns">
                  <button class="btn btn-sm btn-danger" onclick="deleteRosterStudent('${escapeHtml(s.student_number)}')">Remove</button>
                </div>
              </td>
            </tr>
          `;
        }

        return `
          <tr>
            <td class="mono" style="font-weight:700; color:#A78BFA;">${escapeHtml(s.student_number)}</td>
            <td>${
              s.full_name
                ? `<strong>${escapeHtml(s.full_name)}</strong>`
                : '<span style="font-size:0.8rem; color:var(--text-dim); font-style:italic;">Awaiting registration</span>'
            }</td>
            <td class="mono">${escapeHtml(s.username)}</td>
            <td class="mono">Year ${escapeHtml(s.academic_year)}</td>
            <td>
              <span class="badge ${s.status === "active" ? "badge-active" : "badge-inactive"}">
                ${escapeHtml(s.status.toUpperCase())}
              </span>
            </td>
            <td>
              <div class="action-btns">
                <button class="btn btn-sm btn-secondary" onclick="openResetPasswordModal('${s.id}', '${escapeHtml(s.full_name)}')">Reset PW</button>
                <button class="btn btn-sm ${s.status === "active" ? "btn-danger" : "btn-primary"}" onclick="toggleUserStatus('${s.id}', '${s.status === "active" ? "inactive" : "active"}')">
                  ${s.status === "active" ? "Deactivate" : "Activate"}
                </button>
                <button class="btn btn-sm btn-danger" onclick="deleteUser('${s.id}')">Delete</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  // Student Search and Filters
  const studentSearchInput = document.getElementById("search-students");
  const studentYearFilter = document.getElementById("filter-student-year");
  const studentStatusFilter = document.getElementById("filter-student-status");

  function filterStudents() {
    const query = (studentSearchInput?.value || "").toLowerCase().trim();
    const yearVal = studentYearFilter?.value || "ALL";
    const statusVal = studentStatusFilter?.value || "ALL";

    const filtered = allStudents.filter((s) => {
      const matchQuery =
        s.student_number.toLowerCase().includes(query) ||
        s.full_name.toLowerCase().includes(query) ||
        (s.username || "").toLowerCase().includes(query);
      const matchYear = yearVal === "ALL" || String(s.academic_year) === yearVal;
      const matchStatus = statusVal === "ALL" || s.status === statusVal;
      return matchQuery && matchYear && matchStatus;
    });

    renderStudentsTable(filtered);
  }

  if (studentSearchInput) studentSearchInput.addEventListener("input", filterStudents);
  if (studentYearFilter) studentYearFilter.addEventListener("change", filterStudents);
  if (studentStatusFilter) studentStatusFilter.addEventListener("change", filterStudents);

  // Auto-fill Academic Year from Student Number (XX/YYYY/NNN)
  const indivNumberInput = document.getElementById("indiv-student-number");
  const indivYearInput = document.getElementById("indiv-student-year");
  if (indivNumberInput && indivYearInput) {
    indivNumberInput.addEventListener("input", () => {
      const match = indivNumberInput.value.trim().toUpperCase().match(/^[A-Z]{2}\/([0-9]{4})\//);
      if (match) {
        indivYearInput.value = match[1];
      }
    });
  }

  // Add Individual Student to Approved Roster
  const individualStudentForm = document.getElementById("individual-student-form");
  if (individualStudentForm) {
    individualStudentForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const studentNumber = document.getElementById("indiv-student-number").value.trim().toUpperCase();
      const fullName = document.getElementById("indiv-student-name").value.trim();
      const academicYear = parseInt(document.getElementById("indiv-student-year").value, 10);
      const submitBtn = document.getElementById("btn-submit-indiv-student");

      if (!window.isValidStudentNumber(studentNumber)) {
        window.showToast("Invalid student number format. Expected format: XX/YYYY/NNN (e.g. PS/2023/174)", "error");
        return;
      }

      if (!fullName) {
        window.showToast("Full name is required.", "error");
        return;
      }

      if (isNaN(academicYear) || academicYear < 2000 || academicYear > 2100) {
        window.showToast("Academic year must be between 2000 and 2100.", "error");
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Adding...";
      }

      try {
        const { data: existingStudent, error: studErr } = await client
          .from("students")
          .select("id")
          .eq("student_number", studentNumber)
          .maybeSingle();
        if (studErr) throw studErr;

        if (existingStudent) {
          throw new Error("This student already has a registered account.");
        }

        const { data: existingRoster, error: rosErr } = await client
          .from("student_roster")
          .select("student_number, is_registered")
          .eq("student_number", studentNumber)
          .maybeSingle();
        if (rosErr) throw rosErr;

        if (existingRoster) {
          throw new Error(
            existingRoster.is_registered
              ? "This student number is already marked as registered in the roster."
              : "This student number is already in the approved roster."
          );
        }

        const { error: insertErr } = await client.from("student_roster").insert({
          student_number: studentNumber,
          full_name: fullName,
          academic_year: academicYear,
        });
        if (insertErr) throw insertErr;

        await client.from("admin_logs").insert({
          admin_id: profile.id,
          action: "ADD_ROSTER_STUDENT",
          details: { student_number: studentNumber, full_name: fullName, academic_year: academicYear },
        });

        window.showToast(`${studentNumber} added to approved roster!`, "success");
        closeModal("modal-individual-student");
        individualStudentForm.reset();
        await loadStudents();
      } catch (err) {
        window.showToast(err.message || "Failed to add student to roster.", "error");
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = "Add to Roster";
        }
      }
    });
  }

  // Remove a pending (unregistered) student from the roster
  window.deleteRosterStudent = async (studentNumber) => {
    if (!confirm(`Remove ${studentNumber} from the approved registration roster?`)) return;

    try {
      const { error } = await client
        .from("student_roster")
        .delete()
        .eq("student_number", studentNumber)
        .eq("is_registered", false);

      if (error) throw error;

      await client.from("admin_logs").insert({
        admin_id: profile.id,
        action: "REMOVE_ROSTER_STUDENT",
        details: { student_number: studentNumber },
      });

      window.showToast(`${studentNumber} removed from roster.`, "success");
      await loadStudents();
    } catch (err) {
      window.showToast(err.message || "Failed to remove roster entry.", "error");
    }
  };

  // ============================================================================
  // TAB 4: BULK CSV & EXCEL (.XLSX) ROSTER IMPORT
  // ============================================================================
  let parsedBulkRecords = [];
  let importErrors = [];

  const dropzone = document.getElementById("bulk-dropzone");
  const fileInput = document.getElementById("bulk-file-input");
  const fileInfo = document.getElementById("bulk-file-info");
  const fileNameDisplay = document.getElementById("bulk-file-name");
  const previewContainer = document.getElementById("bulk-preview-container");
  const previewTbody = document.getElementById("bulk-preview-tbody");
  const startImportBtn = document.getElementById("btn-start-bulk-import");
  const progressContainer = document.getElementById("bulk-progress-container");
  const progressBar = document.getElementById("bulk-progress-bar");
  const progressText = document.getElementById("bulk-progress-text");
  const resultsContainer = document.getElementById("bulk-results-container");

  if (dropzone && fileInput) {
    dropzone.addEventListener("click", () => fileInput.click());
    dropzone.addEventListener("dragover", (e) => {
      e.preventDefault();
      dropzone.classList.add("dragover");
    });
    dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
    dropzone.addEventListener("drop", (e) => {
      e.preventDefault();
      dropzone.classList.remove("dragover");
      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleBulkFile(e.dataTransfer.files[0]);
      }
    });

    fileInput.addEventListener("change", (e) => {
      if (e.target.files && e.target.files[0]) {
        handleBulkFile(e.target.files[0]);
      }
    });
  }

  async function handleBulkFile(file) {
    if (!file) return;
    fileNameDisplay.textContent = `${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
    fileInfo.classList.remove("hidden");
    resultsContainer.classList.add("hidden");
    progressContainer.classList.add("hidden");

    const ext = file.name.split(".").pop().toLowerCase();

    if (ext === "csv") {
      const text = await file.text();
      parseCSVContent(text);
    } else if (ext === "xlsx" || ext === "xls") {
      if (window.XLSX) {
        const buffer = await file.arrayBuffer();
        const workbook = window.XLSX.read(buffer, { type: "array" });
        const firstSheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[firstSheetName];
        const jsonData = window.XLSX.utils.sheet_to_json(sheet, { header: 1 });
        parseSheetJSContent(jsonData);
      } else {
        window.showToast("Excel reader library loading... please try again in a second.", "info");
      }
    } else {
      window.showToast("Unsupported file type. Please upload a .csv or .xlsx file.", "error");
    }
  }

  function splitCsvLine(line) {
    const result = [];
    let current = "";
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === "," && !inQuotes) {
        result.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  }

  function parseCSVContent(csvText) {
    const cleanText = csvText.replace(/^\uFEFF/, "");
    const lines = cleanText.split(/\r\n|\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      window.showToast("Uploaded file is empty or missing headers.", "error");
      return;
    }

    const records = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = splitCsvLine(lines[i]);
      if (cols.length < 2) continue;

      records.push({
        studentNumber: cols[0] || "",
        fullName: cols[1] || "",
        academicYear: cols[2] || "",
      });
    }

    validateAndPreviewBulk(records);
  }

  function parseSheetJSContent(rows) {
    if (!rows || rows.length < 2) {
      window.showToast("Excel spreadsheet is empty or has no data rows.", "error");
      return;
    }

    const records = [];
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || row.length === 0) continue;
      records.push({
        studentNumber: String(row[0] ?? "").trim(),
        fullName: String(row[1] ?? "").trim(),
        academicYear: String(row[2] ?? "").trim(),
      });
    }

    validateAndPreviewBulk(records);
  }

  function validateAndPreviewBulk(records) {
    parsedBulkRecords = [];
    const seenNumbers = new Set();

    records.forEach((rec, idx) => {
      const rowNum = idx + 2;
      const num = rec.studentNumber.trim().toUpperCase();
      const fullName = rec.fullName.trim();

      let yearStr = String(rec.academicYear || "").trim();
      if (!yearStr && window.isValidStudentNumber(num)) {
        yearStr = num.split("/")[1] || "";
      }
      const parsedYear = parseInt(yearStr, 10);

      let status = "VALID";
      let errorReason = "";

      if (!num || !fullName || !yearStr) {
        status = "INVALID";
        errorReason = "Missing required fields (Student Number, Full Name, or Academic Year)";
      } else if (!window.isValidStudentNumber(num)) {
        status = "INVALID";
        errorReason = "Invalid format (Expected XX/YYYY/NNN)";
      } else if (isNaN(parsedYear) || parsedYear < 2000 || parsedYear > 2100) {
        status = "INVALID";
        errorReason = "Academic year must be between 2000 and 2100";
      } else if (seenNumbers.has(num)) {
        status = "DUPLICATE";
        errorReason = "Duplicate student number in file";
      }

      if (num) seenNumbers.add(num);

      parsedBulkRecords.push({
        studentNumber: num,
        fullName,
        academicYear: isNaN(parsedYear) ? yearStr : parsedYear,
        rowNum,
        status,
        errorReason,
      });
    });

    previewContainer.classList.remove("hidden");
    const previewSlice = parsedBulkRecords.slice(0, 15);

    previewTbody.innerHTML = previewSlice
      .map(
        (r) => `
      <tr>
        <td class="mono">${r.rowNum}</td>
        <td class="mono" style="font-weight:700;">${escapeHtml(r.studentNumber)}</td>
        <td style="font-size:0.8rem; color:var(--text-dim); font-style:italic;">Awaiting registration</td>
        <td class="mono">${escapeHtml(r.academicYear)}</td>
        <td>
          <span class="badge ${
            r.status === "VALID" ? "badge-active" : r.status === "DUPLICATE" ? "badge-upcoming" : "badge-inactive"
          }">
            ${r.status}
          </span>
          ${r.errorReason ? `<div style="font-size:0.7rem; color:#F87171; margin-top:2px;">${escapeHtml(r.errorReason)}</div>` : ""}
        </td>
      </tr>
    `
      )
      .join("");

    const validCount = parsedBulkRecords.filter((r) => r.status === "VALID").length;
    const invalidCount = parsedBulkRecords.length - validCount;

    document.getElementById("bulk-preview-summary").textContent = `Found ${parsedBulkRecords.length} records (${validCount} valid, ${invalidCount} invalid/duplicate)`;
  }

  // Execute Bulk Roster Import directly to public.student_roster (protected by Admin RLS)
  if (startImportBtn) {
    startImportBtn.addEventListener("click", async () => {
      const validRows = parsedBulkRecords.filter((r) => r.status === "VALID");
      if (validRows.length === 0) {
        window.showToast("No valid rows to import.", "warning");
        return;
      }

      startImportBtn.disabled = true;
      progressContainer.classList.remove("hidden");
      progressBar.style.width = "10%";
      progressText.textContent = "Checking existing roster and registered students...";

      try {
        const numbers = validRows.map((r) => r.studentNumber);
        const existingRosterSet = new Set();
        const existingStudentSet = new Set();

        const LOOKUP_CHUNK = 200;
        for (let i = 0; i < numbers.length; i += LOOKUP_CHUNK) {
          const slice = numbers.slice(i, i + LOOKUP_CHUNK);

          const { data: rosterRows, error: rosterCheckErr } = await client
            .from("student_roster")
            .select("student_number")
            .in("student_number", slice);
          if (rosterCheckErr) throw rosterCheckErr;
          (rosterRows || []).forEach((r) => existingRosterSet.add(r.student_number));

          const { data: studentRows, error: studentCheckErr } = await client
            .from("students")
            .select("student_number")
            .in("student_number", slice);
          if (studentCheckErr) throw studentCheckErr;
          (studentRows || []).forEach((s) => existingStudentSet.add(s.student_number));
        }

        progressBar.style.width = "35%";

        const rowsToInsert = [];
        const failed = [];

        for (const row of validRows) {
          if (existingStudentSet.has(row.studentNumber)) {
            failed.push({
              studentNumber: row.studentNumber,
              fullName: row.fullName,
              academicYear: row.academicYear,
              reason: "Student already has a registered account.",
            });
          } else if (existingRosterSet.has(row.studentNumber)) {
            failed.push({
              studentNumber: row.studentNumber,
              fullName: row.fullName,
              academicYear: row.academicYear,
              reason: "Student number already exists in approved roster.",
            });
          } else {
            rowsToInsert.push({
              student_number: row.studentNumber,
              full_name: row.fullName,
              academic_year: row.academicYear,
            });
          }
        }

        let successCount = 0;
        const INSERT_CHUNK = 100;

        for (let i = 0; i < rowsToInsert.length; i += INSERT_CHUNK) {
          const chunk = rowsToInsert.slice(i, i + INSERT_CHUNK);
          progressText.textContent = `Importing ${Math.min(i + chunk.length, rowsToInsert.length)} of ${rowsToInsert.length} approved students...`;

          const { error: insertErr } = await client.from("student_roster").insert(chunk);

          if (insertErr) {
            for (const item of chunk) {
              const { error: singleErr } = await client.from("student_roster").insert(item);
              if (singleErr) {
                failed.push({
                  studentNumber: item.student_number,
                  fullName: item.full_name,
                  academicYear: item.academic_year,
                  reason: singleErr.message,
                });
              } else {
                successCount++;
              }
            }
          } else {
            successCount += chunk.length;
          }

          const pct = 35 + Math.round(((i + chunk.length) / Math.max(rowsToInsert.length, 1)) * 60);
          progressBar.style.width = `${pct}%`;
        }

        await client.from("admin_logs").insert({
          admin_id: profile.id,
          action: "BULK_ROSTER_IMPORT",
          details: {
            totalRows: validRows.length,
            successCount,
            failureCount: failed.length,
          },
        });

        progressBar.style.width = "100%";
        progressText.textContent = "Roster import complete!";

        resultsContainer.classList.remove("hidden");
        document.getElementById("bulk-stat-total").textContent = validRows.length;
        document.getElementById("bulk-stat-success").textContent = successCount;
        document.getElementById("bulk-stat-failed").textContent = failed.length;

        importErrors = failed;
        const dlErrorBtn = document.getElementById("btn-download-error-report");
        if (dlErrorBtn) {
          dlErrorBtn.style.display = importErrors.length > 0 ? "inline-flex" : "none";
        }

        window.showToast(`Added ${successCount} students to the approved registration roster!`, "success");
      } catch (err) {
        window.showToast(err.message || "Roster import failed.", "error");
        progressText.textContent = "Error: " + (err.message || "Roster import failed.");
      } finally {
        startImportBtn.disabled = false;
      }
    });
  }

  // Download Error Report CSV
  const downloadErrorBtn = document.getElementById("btn-download-error-report");
  if (downloadErrorBtn) {
    downloadErrorBtn.addEventListener("click", () => {
      if (importErrors.length === 0) return;
      let csvContent = "Student Number,Full Name,Academic Year,Failure Reason\n";
      importErrors.forEach((e) => {
        const cleanReason = String(e.reason || "").replace(/"/g, '""');
        const cleanName = String(e.fullName || "").replace(/"/g, '""');
        csvContent += `"${e.studentNumber}","${cleanName}","${e.academicYear}","${cleanReason}"\n`;
      });
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `padura_roster_errors_${Date.now()}.csv`;
      a.click();
    });
  }

  // ============================================================================
  // TAB 5: PARENT MANAGEMENT
  // ============================================================================
  let allParents = [];

  async function loadParents() {
    try {
      const { data, error } = await client
        .from("parents")
        .select(`
          id,
          phone,
          notes,
          profiles (
            username,
            full_name,
            status,
            created_at
          ),
          parent_students (
            students (
              id,
              student_number,
              profiles (
                full_name
              )
            )
          )
        `);

      if (error) throw error;
      allParents = (data || []).map((p) => ({
        id: p.id,
        phone: p.phone,
        notes: p.notes,
        username: p.profiles?.username || "N/A",
        full_name: p.profiles?.full_name || "N/A",
        status: p.profiles?.status || "active",
        linkedStudents: (p.parent_students || []).map((ps) => ({
          id: ps.students.id,
          student_number: ps.students.student_number,
          full_name: ps.students.profiles?.full_name || "",
        })),
      }));

      renderParentsTable(allParents);
    } catch (err) {
      window.showToast("Failed to load parents: " + err.message, "error");
    }
  }

  function renderParentsTable(list) {
    const tbody = document.getElementById("parents-table-body");
    if (!tbody) return;

    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" class="text-center" style="padding: 2rem; color:var(--text-dim);">No parent accounts created yet.</td></tr>`;
      return;
    }

    tbody.innerHTML = list
      .map(
        (p) => `
      <tr>
        <td>
          <strong>${escapeHtml(p.full_name)}</strong>
          <div class="mono" style="font-size:0.75rem; color:var(--text-dim);">${escapeHtml(p.username)}</div>
        </td>
        <td class="mono">${escapeHtml(p.phone || "N/A")}</td>
        <td>
          <div style="display:flex; flex-wrap:wrap; gap:0.35rem;">
            ${
              p.linkedStudents.length === 0
                ? '<span style="color:var(--text-dim); font-size:0.75rem;">None</span>'
                : p.linkedStudents
                    .map(
                      (s) => `<span class="badge badge-upcoming mono" title="${escapeHtml(s.full_name)}">${s.student_number}</span>`
                    )
                    .join("")
            }
          </div>
        </td>
        <td>
          <span class="badge ${p.status === "active" ? "badge-active" : "badge-inactive"}">
            ${p.status.toUpperCase()}
          </span>
        </td>
        <td>
          <div class="action-btns">
            <button class="btn btn-sm btn-secondary" onclick="openResetPasswordModal('${p.id}', '${escapeHtml(p.full_name)}')">Reset PW</button>
            <button class="btn btn-sm ${p.status === "active" ? "btn-danger" : "btn-primary"}" onclick="toggleUserStatus('${p.id}', '${p.status === "active" ? "inactive" : "active"}')">
              ${p.status === "active" ? "Deactivate" : "Activate"}
            </button>
            <button class="btn btn-sm btn-danger" onclick="deleteUser('${p.id}')">Delete</button>
          </div>
        </td>
      </tr>
    `
      )
      .join("");
  }

  // Add Parent Form
  const addParentForm = document.getElementById("add-parent-form");
  if (addParentForm) {
    addParentForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const username = document.getElementById("parent-username").value.trim().toLowerCase();
      const fullName = document.getElementById("parent-name").value.trim();
      const phone = document.getElementById("parent-phone").value.trim();
      const password = document.getElementById("parent-password").value.trim();
      const notes = document.getElementById("parent-notes").value.trim();
      const studentNumbersInput = document.getElementById("parent-assign-students").value.trim();

      // Resolve student numbers to student IDs
      const rawNumbers = studentNumbersInput
        .split(",")
        .map((n) => n.trim().toUpperCase())
        .filter((n) => n.length > 0);

      const matchedStudentIds = [];
      for (const num of rawNumbers) {
        const found = allStudents.find((s) => s.student_number === num && s.isRegistered && s.id);
        if (found) matchedStudentIds.push(found.id);
      }

      try {
        const { data: { session } } = await client.auth.getSession();
        const token = session?.access_token;

        const response = await fetch(window.PADURA_CONFIG.EDGE_MANAGE_USER_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            action: "create_parent",
            username,
            fullName,
            phone,
            password,
            notes,
            studentIds: matchedStudentIds,
          }),
        });

        const resData = await response.json();
        if (!response.ok || resData.error) {
          throw new Error(resData.error || "Failed to create parent account.");
        }

        window.showToast("Parent account created successfully!", "success");
        closeModal("modal-add-parent");
        addParentForm.reset();
        await loadParents();
      } catch (err) {
        window.showToast(err.message, "error");
      }
    });
  }

  // ============================================================================
  // TAB 6: AUDIT LOGS
  // ============================================================================
  async function loadAuditLogs() {
    try {
      const { data: adminLogs } = await client
        .from("admin_logs")
        .select("*")
        .order("timestamp", { ascending: false })
        .limit(20);

      const adminTbody = document.getElementById("full-admin-logs-tbody");
      if (adminTbody) {
        adminTbody.innerHTML = (adminLogs || [])
          .map(
            (al) => `
          <tr>
            <td class="mono">${window.formatDateTime(al.timestamp)}</td>
            <td><span class="badge badge-upcoming mono">${escapeHtml(al.action)}</span></td>
            <td style="font-size:0.8rem; color:var(--text-muted); font-family:var(--font-mono);">${escapeHtml(JSON.stringify(al.details))}</td>
          </tr>
        `
          )
          .join("");
      }
    } catch (err) {
      console.warn("Could not load audit logs:", err);
    }
  }

  // ============================================================================
  // SHARED USER MANAGEMENT ACTIONS (Reset PW, Toggle Status, Delete)
  // ============================================================================
  let activeResetUserId = null;

  window.openResetPasswordModal = (userId, userName) => {
    activeResetUserId = userId;
    document.getElementById("reset-pw-user-name").textContent = userName;
    document.getElementById("reset-pw-input").value = "";
    openModal("modal-reset-password");
  };

  const resetPwForm = document.getElementById("reset-password-form");
  if (resetPwForm) {
    resetPwForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const newPassword = document.getElementById("reset-pw-input").value.trim();
      if (!activeResetUserId || newPassword.length < 6) {
        window.showToast("Password must be at least 6 characters.", "warning");
        return;
      }

      try {
        const { data: { session } } = await client.auth.getSession();
        const token = session?.access_token;

        const response = await fetch(window.PADURA_CONFIG.EDGE_MANAGE_USER_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            action: "reset_password",
            targetUserId: activeResetUserId,
            newPassword,
          }),
        });

        const resData = await response.json();
        if (!response.ok || resData.error) throw new Error(resData.error);

        window.showToast("User password successfully reset!", "success");
        closeModal("modal-reset-password");
      } catch (err) {
        window.showToast(err.message, "error");
      }
    });
  }

  window.toggleUserStatus = async (userId, targetStatus) => {
    if (!confirm(`Are you sure you want to set this account to ${targetStatus.toUpperCase()}?`)) return;

    try {
      const { data: { session } } = await client.auth.getSession();
      const token = session?.access_token;

      const response = await fetch(window.PADURA_CONFIG.EDGE_MANAGE_USER_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "toggle_status",
          targetUserId: userId,
          status: targetStatus,
        }),
      });

      const resData = await response.json();
      if (!response.ok || resData.error) throw new Error(resData.error);

      window.showToast(`Account set to ${targetStatus}!`, "success");
      await loadStudents();
      await loadParents();
    } catch (err) {
      window.showToast(err.message, "error");
    }
  };

  window.deleteUser = async (userId) => {
    if (!confirm("Are you sure you want to permanently delete this user? This cannot be undone.")) return;

    try {
      const { data: { session } } = await client.auth.getSession();
      const token = session?.access_token;

      const response = await fetch(window.PADURA_CONFIG.EDGE_MANAGE_USER_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "delete_user",
          targetUserId: userId,
        }),
      });

      const resData = await response.json();
      if (!response.ok || resData.error) throw new Error(resData.error);

      window.showToast("User deleted.", "success");
      await loadStudents();
      await loadParents();
    } catch (err) {
      window.showToast(err.message, "error");
    }
  };

  // Helper Modal Utilities
  window.openModal = (id) => {
    const m = document.getElementById(id);
    if (m) m.classList.add("open");
  };

  window.closeModal = (id) => {
    const m = document.getElementById(id);
    if (m) m.classList.remove("open");
  };

  function escapeHtml(str) {
    if (!str) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  // Bind logout button
  const logoutBtn = document.getElementById("btn-logout");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => window.PaduraAuth.logout());
  }

  // Initial Load
  loadOverviewStats();
});
