import { useCallback, useEffect, useState } from "react";
import "./App.css";

const API_BASE = import.meta.env.VITE_API_URL || "/dairy";

const formatINR = (value) =>
  `₹${Number(value || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 0,
  })}`;

const formatLitres = (value) =>
  Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

const buildChartPaths = (series) => {
  if (!series || series.length === 0) {
    return { linePath: "", areaPath: "", maxVal: 1500, points: [] };
  }
  const values = series.map((p) => Number(p.litres || 0));
  const rawMax = Math.max(...values, 100);
  const maxVal = Math.ceil(rawMax / 50) * 50 || 100;
  const width = 600;
  const height = 180;
  const points = values.map((v, i) => ({
    x: series.length === 1 ? 0 : (i / (series.length - 1)) * width,
    y: height - (v / maxVal) * (height - 20) - 10,
    day: series[i].day,
    litres: v,
  }));

  let linePath = `M${points[0].x} ${points[0].y.toFixed(1)}`;
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    const cx = ((prev.x + curr.x) / 2).toFixed(1);
    linePath += ` C${cx} ${prev.y.toFixed(1)} ${cx} ${curr.y.toFixed(1)} ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
  }
  const areaPath = `${linePath} L${width} ${height} L0 ${height}Z`;
  return { linePath, areaPath, maxVal, points };
};

async function fetchAppSnapshot(chartRange) {
  const [dashRes, colRes, farmerRes, reportRes, settingsRes, supportRes] =
    await Promise.all([
      fetch(`${API_BASE}/dashboard/?range=${encodeURIComponent(chartRange)}`),
      fetch(`${API_BASE}/collections/`),
      fetch(`${API_BASE}/farmers/`),
      fetch(`${API_BASE}/reports/`),
      fetch(`${API_BASE}/settings/`),
      fetch(`${API_BASE}/support/`),
    ]);

  if (
    !dashRes.ok ||
    !colRes.ok ||
    !farmerRes.ok ||
    !reportRes.ok ||
    !settingsRes.ok ||
    !supportRes.ok
  ) {
    throw new Error("Could not connect to Django backend at /dairy.");
  }

  const [dashboard, collections, farmers, reports, settings, tickets] =
    await Promise.all([
      dashRes.json(),
      colRes.json(),
      farmerRes.json(),
      reportRes.json(),
      settingsRes.json(),
      supportRes.json(),
    ]);

  return { dashboard, collections, farmers, reports, settings, tickets };
}

const Icon = ({ children }) => (
  <span className="icon" aria-hidden="true">
    {children}
  </span>
);

const EMPTY_COLLECTION_FORM = {
  id: null,
  farmer: "",
  milk_type: "Cow milk",
  litres: "",
  fat: "",
  amount: "",
  status: "Pending",
};

const EMPTY_FARMER_FORM = {
  id: null,
  name: "",
  code: "",
  phone: "",
  color: "mint",
  is_active: true,
};

const HASH_TO_TAB = {
  "#dashboard": "overview",
  "#overview": "overview",
  "#collection": "collection",
  "#farmers": "farmers",
  "#payments": "payments",
  "#reports": "reports",
};

const TAB_TO_HASH = {
  overview: "#dashboard",
  collection: "#collection",
  farmers: "#farmers",
  payments: "#payments",
  reports: "#reports",
};

export default function App() {
  const [activeTab, setActiveTab] = useState(
    () => HASH_TO_TAB[window.location.hash] || "overview"
  );
  const [chartRange, setChartRange] = useState("this_week");
  const [dashboard, setDashboard] = useState(null);
  const [collections, setCollections] = useState([]);
  const [farmers, setFarmers] = useState([]);
  const [reports, setReports] = useState(null);
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  const [collectionStatusFilter, setCollectionStatusFilter] = useState("All");
  const [collectionTypeFilter, setCollectionTypeFilter] = useState("All");
  const [paymentFilter, setPaymentFilter] = useState("All");

  const [showCollectionModal, setShowCollectionModal] = useState(false);
  const [collectionForm, setCollectionForm] = useState(EMPTY_COLLECTION_FORM);

  const [showFarmerModal, setShowFarmerModal] = useState(false);
  const [farmerForm, setFarmerForm] = useState(EMPTY_FARMER_FORM);

  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [settingsForm, setSettingsForm] = useState({
    admin_name: "Shivani",
    admin_role: "Dairy administrator",
    dairy_name: "DudhSetu",
    avg_snf: "8.7",
    temperature_c: "4.2",
    cow_rate: "45",
    buffalo_rate: "65",
  });

  const [showSupportModal, setShowSupportModal] = useState(false);
  const [supportForm, setSupportForm] = useState({ subject: "", message: "" });
  const [submitting, setSubmitting] = useState(false);
  const [hoveredDayIndex, setHoveredDayIndex] = useState(null);
  const [selectedFarmerId, setSelectedFarmerId] = useState(null);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [isInstalledApp, setIsInstalledApp] = useState(() =>
    window.matchMedia("(display-mode: standalone)").matches
  );
  const [showInstallHelpModal, setShowInstallHelpModal] = useState(false);
  const [theme, setTheme] = useState(
    () => localStorage.getItem("dudhsetu-theme") || "light"
  );

  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      localStorage.setItem("dudhsetu-theme", next);
      return next;
    });
  };

  const navigateTo = (tab, options = {}) => {
    setActiveTab(tab);
    window.history.replaceState(null, "", TAB_TO_HASH[tab] || "#dashboard");
    setShowNotifications(false);
    if (options.paymentFilter) {
      setPaymentFilter(options.paymentFilter);
    }
  };

  const applySnapshot = useCallback((snapshot) => {
    setError("");
    setDashboard(snapshot.dashboard);
    setCollections(snapshot.collections);
    setFarmers(snapshot.farmers);
    setReports(snapshot.reports);
    setTickets(snapshot.tickets);
    setSettingsForm({
      admin_name: snapshot.settings.admin_name || "Shivani",
      admin_role: snapshot.settings.admin_role || "Dairy administrator",
      dairy_name: snapshot.settings.dairy_name || "DudhSetu",
      avg_snf: String(snapshot.settings.avg_snf ?? "8.7"),
      temperature_c: String(snapshot.settings.temperature_c ?? "4.2"),
      cow_rate: String(snapshot.settings.cow_rate ?? "45"),
      buffalo_rate: String(snapshot.settings.buffalo_rate ?? "65"),
    });
    setCollectionForm((prev) =>
      prev.farmer || snapshot.farmers.length === 0
        ? prev
        : { ...prev, farmer: String(snapshot.farmers[0].id) }
    );
  }, []);

  const refreshAll = useCallback(
    async (rangeOverride) => {
      try {
        const snapshot = await fetchAppSnapshot(rangeOverride || chartRange);
        applySnapshot(snapshot);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to connect to Django backend."
        );
      } finally {
        setLoading(false);
      }
    },
    [applySnapshot, chartRange]
  );

  useEffect(() => {
    let active = true;
    fetchAppSnapshot(chartRange)
      .then((snapshot) => {
        if (active) applySnapshot(snapshot);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to connect to Django backend."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applySnapshot, chartRange]);

  useEffect(() => {
    const onBeforeInstall = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    const onAppInstalled = () => {
      setIsInstalledApp(true);
      setInstallPrompt(null);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        setShowCollectionModal(false);
        setShowFarmerModal(false);
        setShowSettingsModal(false);
        setShowSupportModal(false);
        setShowNotifications(false);
        setShowInstallHelpModal(false);
        setSelectedFarmerId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleInstallApp = async () => {
    if (installPrompt) {
      installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstallPrompt(null);
        showToast("Installing DudhSetu app...");
      }
      return;
    }
    setShowInstallHelpModal(true);
  };

  const showToast = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(""), 3000);
  };

  const openNewCollectionModal = () => {
    setCollectionForm({
      ...EMPTY_COLLECTION_FORM,
      farmer: farmers[0] ? String(farmers[0].id) : "",
    });
    setShowCollectionModal(true);
  };

  const openEditCollectionModal = (item) => {
    setCollectionForm({
      id: item.id,
      farmer: String(item.farmer),
      milk_type: item.milk_type,
      litres: String(item.litres),
      fat: String(item.fat),
      amount: String(item.amount),
      status: item.status,
    });
    setShowCollectionModal(true);
  };

  const handleCollectionFieldChange = (field, value) => {
    setCollectionForm((prev) => {
      const next = { ...prev, [field]: value };
      if ((field === "litres" || field === "milk_type") && !prev.id) {
        const litresNum = parseFloat(next.litres);
        if (!Number.isNaN(litresNum) && litresNum > 0) {
          const rate =
            next.milk_type === "Buffalo milk"
              ? Number(settingsForm.buffalo_rate || 65)
              : Number(settingsForm.cow_rate || 45);
          next.amount = String(Math.round(litresNum * rate));
        }
      }
      return next;
    });
  };

  const handleSaveCollection = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const isEdit = Boolean(collectionForm.id);
      const url = isEdit
        ? `${API_BASE}/collections/${collectionForm.id}/`
        : `${API_BASE}/collections/`;
      const res = await fetch(url, {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          farmer: Number(collectionForm.farmer),
          milk_type: collectionForm.milk_type,
          litres: collectionForm.litres,
          fat: collectionForm.fat,
          amount: collectionForm.amount,
          status: collectionForm.status,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(
          Object.values(body).flat().join(" ") || "Failed to save collection."
        );
      }
      setShowCollectionModal(false);
      await refreshAll();
      showToast(isEdit ? "Collection updated." : "Collection recorded.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteCollection = async (id) => {
    try {
      const res = await fetch(`${API_BASE}/collections/${id}/`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Could not delete collection.");
      await refreshAll();
      showToast("Collection deleted.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    }
  };

  const handleToggleStatus = async (item) => {
    const nextStatus = item.status === "Verified" ? "Pending" : "Verified";
    try {
      const res = await fetch(`${API_BASE}/collections/${item.id}/`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) throw new Error("Could not update status.");
      await refreshAll();
      showToast(`Marked ${item.farmer_name} as ${nextStatus}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed.");
    }
  };

  const handleVerifyAllPending = async () => {
    try {
      const res = await fetch(`${API_BASE}/collections/verify_all/`, {
        method: "POST",
      });
      if (!res.ok) throw new Error("Failed to verify pending payments.");
      const data = await res.json();
      await refreshAll();
      showToast(`Verified ${data.verified_count} pending payments.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Batch verify failed.");
    }
  };

  const openNewFarmerModal = () => {
    setFarmerForm(EMPTY_FARMER_FORM);
    setShowFarmerModal(true);
  };

  const openEditFarmerModal = (f) => {
    setFarmerForm({
      id: f.id,
      name: f.name,
      code: f.code,
      phone: f.phone || "",
      color: f.color || "mint",
      is_active: f.is_active,
    });
    setShowFarmerModal(true);
  };

  const handleSaveFarmer = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const isEdit = Boolean(farmerForm.id);
      const url = isEdit
        ? `${API_BASE}/farmers/${farmerForm.id}/`
        : `${API_BASE}/farmers/`;
      const res = await fetch(url, {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: farmerForm.name,
          code: farmerForm.code,
          phone: farmerForm.phone,
          color: farmerForm.color,
          is_active: farmerForm.is_active,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(
          Object.values(body).flat().join(" ") || "Failed to save farmer."
        );
      }
      const saved = await res.json();
      setShowFarmerModal(false);
      setFarmerForm(EMPTY_FARMER_FORM);
      setCollectionForm((prev) => ({ ...prev, farmer: String(saved.id) }));
      await refreshAll();
      showToast(isEdit ? "Farmer updated." : "Farmer added.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save farmer.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleFarmerActive = async (f) => {
    try {
      const res = await fetch(`${API_BASE}/farmers/${f.id}/`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !f.is_active }),
      });
      if (!res.ok) throw new Error("Failed to update farmer status.");
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed.");
    }
  };

  const handleDeleteFarmer = async (id) => {
    try {
      const res = await fetch(`${API_BASE}/farmers/${id}/`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to delete farmer.");
      await refreshAll();
      showToast("Farmer removed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/settings/`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settingsForm),
      });
      if (!res.ok) throw new Error("Failed to update settings.");
      setShowSettingsModal(false);
      await refreshAll();
      showToast("Profile & dairy settings updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save settings.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitSupport = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/support/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(supportForm),
      });
      if (!res.ok) throw new Error("Failed to send support request.");
      setSupportForm({ subject: "", message: "" });
      await refreshAll();
      showToast("Support ticket submitted.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Support submit failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const stats = dashboard?.stats || {
    today_collection_litres: 0,
    active_farmers: 0,
    today_payout: 0,
    pending_payments: 0,
    pending_farmers_count: 0,
    collections_count: 0,
    verified_count: 0,
  };

  const adminName = dashboard?.admin?.name || settingsForm.admin_name || "Shivani";
  const adminFirstName = adminName.split(" ")[0] || adminName;
  const adminInitials = dashboard?.admin?.initials || "SH";
  const adminRole = dashboard?.admin?.role || settingsForm.admin_role;
  const dairyName = dashboard?.admin?.dairy_name || settingsForm.dairy_name;

  const quality = dashboard?.quality || {
    overall: "Good",
    score_percent: 74,
    avg_fat: 4.6,
    avg_snf: 8.7,
    temperature_c: 4.2,
  };

  const chartSeries = dashboard?.chart?.series || [];
  const { linePath, areaPath, maxVal, points } = buildChartPaths(chartSeries);
  const selectedFarmer =
    farmers.find((f) => f.id === selectedFarmerId) || null;
  const selectedFarmerCollections = selectedFarmer
    ? collections.filter((c) => c.farmer === selectedFarmer.id)
    : [];

  const pendingNotifications = collections.filter((c) => c.status === "Pending");

  const searchLower = searchQuery.trim().toLowerCase();

  const filteredCollections = collections.filter((item) => {
    if (
      activeTab === "collection" &&
      collectionStatusFilter !== "All" &&
      item.status !== collectionStatusFilter
    ) {
      return false;
    }
    if (
      activeTab === "collection" &&
      collectionTypeFilter !== "All" &&
      item.milk_type !== collectionTypeFilter
    ) {
      return false;
    }
    if (
      activeTab === "payments" &&
      paymentFilter !== "All" &&
      item.status !== paymentFilter
    ) {
      return false;
    }
    if (!searchLower) return true;
    return (
      item.farmer_name.toLowerCase().includes(searchLower) ||
      item.farmer_code.toLowerCase().includes(searchLower) ||
      item.milk_type.toLowerCase().includes(searchLower)
    );
  });

  const filteredFarmers = farmers.filter((f) => {
    if (!searchLower) return true;
    return (
      f.name.toLowerCase().includes(searchLower) ||
      f.code.toLowerCase().includes(searchLower) ||
      (f.phone || "").toLowerCase().includes(searchLower)
    );
  });

  const pageLabels = {
    overview: "Overview",
    collection: "Milk collection",
    farmers: "Farmers",
    payments: "Payments",
    reports: "Reports",
  };

  return (
    <div className="app-shell" data-theme={theme}>
      <aside className="sidebar">
        <div
          className="brand"
          role="button"
          tabIndex={0}
          onClick={() => navigateTo("overview")}
          onKeyDown={(e) => e.key === "Enter" && navigateTo("overview")}
        >
          <div className="brand-mark">✦</div>
          <div>
            <strong>
              {dairyName.slice(0, 4)}
              <span>{dairyName.slice(4) || "Setu"}</span>
            </strong>
            <small>DAIRY MANAGEMENT</small>
          </div>
        </div>
        <div className="workspace-label">WORKSPACE</div>
        <nav>
          <a
            className={`nav-item ${activeTab === "overview" ? "active" : ""}`}
            href="#dashboard"
            onClick={(e) => {
              e.preventDefault();
              navigateTo("overview");
            }}
          >
            <Icon>▦</Icon>Overview
          </a>
          <a
            className={`nav-item ${activeTab === "collection" ? "active" : ""}`}
            href="#collection"
            onClick={(e) => {
              e.preventDefault();
              navigateTo("collection");
            }}
          >
            <Icon>◉</Icon>Milk collection
          </a>
          <a
            className={`nav-item ${activeTab === "farmers" ? "active" : ""}`}
            href="#farmers"
            onClick={(e) => {
              e.preventDefault();
              navigateTo("farmers");
            }}
          >
            <Icon>♙</Icon>Farmers
          </a>
          <a
            className={`nav-item ${activeTab === "payments" ? "active" : ""}`}
            href="#payments"
            onClick={(e) => {
              e.preventDefault();
              navigateTo("payments", { paymentFilter: "All" });
            }}
          >
            <Icon>₹</Icon>Payments
          </a>
          <a
            className={`nav-item ${activeTab === "reports" ? "active" : ""}`}
            href="#reports"
            onClick={(e) => {
              e.preventDefault();
              navigateTo("reports");
            }}
          >
            <Icon>▤</Icon>Reports
          </a>
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="help-icon">✳</div>
            <strong>Need a hand?</strong>
            <p>Our team is here to help your dairy grow.</p>
            <button type="button" onClick={() => setShowSupportModal(true)}>
              Get support <span>↗</span>
            </button>
          </div>
          <div
            className="user-profile clickable"
            role="button"
            tabIndex={0}
            onClick={() => setShowSettingsModal(true)}
            onKeyDown={(e) => e.key === "Enter" && setShowSettingsModal(true)}
            title="Open profile & dairy settings"
          >
            <div className="avatar admin">{adminInitials}</div>
            <div>
              <strong>{adminName}</strong>
              <small>{adminRole}</small>
            </div>
            <span className="more">···</span>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="crumb">
            <button
              type="button"
              className="crumb-link"
              onClick={() => navigateTo("overview")}
            >
              Pages
            </button>{" "}
            <span>/</span> <b>{pageLabels[activeTab]}</b>
          </div>
          <div className="top-actions">
            {showSearch && (
              <input
                type="search"
                className="search-input"
                placeholder="Search farmer, code, milk..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                autoFocus
              />
            )}
            <button
              type="button"
              className="icon-button"
              aria-label="Toggle theme"
              onClick={toggleTheme}
              title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            >
              {theme === "dark" ? "☀" : "☾"}
            </button>
            <button
              type="button"
              className="icon-button"
              aria-label="Search"
              onClick={() => setShowSearch((s) => !s)}
              title="Search"
            >
              ⌕
            </button>
            <div className="notif-wrap">
              <button
                type="button"
                className="icon-button notification"
                aria-label="Notifications"
                onClick={() => setShowNotifications((s) => !s)}
                title="Notifications"
              >
                ♧{pendingNotifications.length > 0 && <i />}
              </button>
              {showNotifications && (
                <div className="notif-dropdown">
                  <div className="notif-head">
                    <strong>Notifications</strong>
                    <span>{pendingNotifications.length} pending</span>
                  </div>
                  {pendingNotifications.length === 0 ? (
                    <div className="notif-empty">All collections are verified.</div>
                  ) : (
                    pendingNotifications.slice(0, 5).map((n) => (
                      <button
                        type="button"
                        key={n.id}
                        className="notif-item"
                        onClick={() =>
                          navigateTo("payments", { paymentFilter: "Pending" })
                        }
                      >
                        <strong>
                          {n.farmer_name} ({n.farmer_code})
                        </strong>
                        <span>
                          {n.litres} L · {formatINR(n.amount)} pending
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
            {!isInstalledApp && (
              <button
                type="button"
                className="install-app-btn"
                onClick={handleInstallApp}
                title="Install DudhSetu as desktop or mobile app"
              >
                ⬇ Install App
              </button>
            )}
            <div className="top-date">
              ☼ <span>Tuesday, 12 August 2025</span>
            </div>
          </div>
        </header>

        <div className="content">
          <section className="welcome-row">
            <div>
              <div className="eyebrow">TUESDAY, 12 AUGUST 2025</div>
              <h1>
                Good morning, {adminFirstName} <span>☀</span>
              </h1>
              <p>Here’s what’s happening at your dairy today.</p>
            </div>
            <div className="action-row">
              {activeTab === "farmers" && (
                <button
                  type="button"
                  className="secondary-button"
                  onClick={openNewFarmerModal}
                >
                  ＋ Add farmer
                </button>
              )}
              {activeTab === "payments" && stats.pending_payments > 0 && (
                <button
                  type="button"
                  className="secondary-button"
                  onClick={handleVerifyAllPending}
                >
                  ✓ Verify all pending
                </button>
              )}
              {activeTab === "reports" && (
                <a
                  className="secondary-button link-btn"
                  href={`${API_BASE}/reports/export/`}
                >
                  ↓ Export CSV
                </a>
              )}
              <button
                type="button"
                className="primary-button"
                onClick={openNewCollectionModal}
              >
                <span>＋</span> Record collection
              </button>
            </div>
          </section>

          {error && (
            <div className="error-banner">
              <span>{error}</span>
              <button type="button" onClick={() => refreshAll()}>
                Retry
              </button>
            </div>
          )}

          <section className="stats-grid">
            <article
              className="stat-card clickable"
              onClick={() => navigateTo("collection")}
            >
              <div className="stat-top">
                <span>Today’s collection</span>
                <span className="stat-symbol green">◉</span>
              </div>
              <div className="stat-value">
                {formatLitres(stats.today_collection_litres)} <small>L</small>
              </div>
              <div className="stat-foot">
                <span className="trend">↗ Live</span>
                <span>{stats.collections_count} entries</span>
                <div className="sparkline">
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                </div>
              </div>
            </article>
            <article
              className="stat-card clickable"
              onClick={() => navigateTo("farmers")}
            >
              <div className="stat-top">
                <span>Active farmers</span>
                <span className="stat-symbol blue">♙</span>
              </div>
              <div className="stat-value">
                {stats.active_farmers} <small>farmers</small>
              </div>
              <div className="stat-foot">
                <span className="trend">{farmers.length} total</span>
                <span>in directory</span>
              </div>
            </article>
            <article
              className="stat-card clickable"
              onClick={() =>
                navigateTo("payments", { paymentFilter: "All" })
              }
            >
              <div className="stat-top">
                <span>Today’s payout</span>
                <span className="stat-symbol amber">₹</span>
              </div>
              <div className="stat-value">{formatINR(stats.today_payout)}</div>
              <div className="stat-foot">
                <span className="muted-dot">●</span>
                <span>Across {stats.collections_count} collections</span>
              </div>
            </article>
            <article
              className="stat-card clickable"
              onClick={() =>
                navigateTo("payments", { paymentFilter: "Pending" })
              }
            >
              <div className="stat-top">
                <span>Pending payments</span>
                <span className="stat-symbol rose">◷</span>
              </div>
              <div className="stat-value">
                {formatINR(stats.pending_payments)}
              </div>
              <div className="stat-foot">
                <span className="due-tag">
                  {stats.pending_farmers_count} farmers
                </span>
                <span>need attention</span>
              </div>
            </article>
          </section>

          {activeTab === "overview" && (
            <>
              <section className="middle-grid">
                <article className="panel collection-panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Milk collection</h2>
                      <p>Daily volume across the week</p>
                    </div>
                    <select
                      aria-label="Chart range"
                      className="select-button"
                      value={chartRange}
                      onChange={(e) => setChartRange(e.target.value)}
                    >
                      <option value="this_week">This week</option>
                      <option value="last_week">Last week</option>
                    </select>
                  </div>
                  <div className="chart-legend">
                    <span>
                      <i className="legend-dot actual" />
                      {chartRange === "this_week" ? "This week" : "Last week"}
                    </span>
                    <span>
                      <i className="legend-dot previous" />
                      Target baseline
                    </span>
                  </div>
                  <div className="chart">
                    <div className="y-labels">
                      <span>{maxVal} L</span>
                      <span>{Math.round(maxVal * 0.66)} L</span>
                      <span>{Math.round(maxVal * 0.33)} L</span>
                      <span>0 L</span>
                    </div>
                    <div className="chart-content">
                      <div className="gridline g1" />
                      <div className="gridline g2" />
                      <div className="gridline g3" />
                      <div className="gridline g4" />
                      {linePath && (
                        <svg
                          viewBox="0 0 600 180"
                          preserveAspectRatio="none"
                          className="chart-svg"
                        >
                          <defs>
                            <linearGradient
                              id="fill"
                              x1="0"
                              x2="0"
                              y1="0"
                              y2="1"
                            >
                              <stop
                                offset="0%"
                                stopColor="#15966f"
                                stopOpacity=".18"
                              />
                              <stop
                                offset="100%"
                                stopColor="#15966f"
                                stopOpacity="0"
                              />
                            </linearGradient>
                          </defs>
                          <path d={areaPath} fill="url(#fill)" />
                          <path
                            d={linePath}
                            fill="none"
                            stroke="#15966f"
                            strokeWidth="3"
                            vectorEffect="non-scaling-stroke"
                            strokeLinecap="round"
                          />
                          {hoveredDayIndex !== null && points[hoveredDayIndex] && (
                            <>
                              <line
                                x1={points[hoveredDayIndex].x}
                                y1={0}
                                x2={points[hoveredDayIndex].x}
                                y2={180}
                                stroke="#15966f"
                                strokeOpacity="0.28"
                                strokeDasharray="4 4"
                                vectorEffect="non-scaling-stroke"
                              />
                              <circle
                                cx={points[hoveredDayIndex].x}
                                cy={points[hoveredDayIndex].y}
                                r="5"
                                fill="#ffffff"
                                stroke="#15966f"
                                strokeWidth="3"
                                vectorEffect="non-scaling-stroke"
                              />
                            </>
                          )}
                        </svg>
                      )}
                      <div
                        className="chart-hover-layer"
                        onMouseLeave={() => setHoveredDayIndex(null)}
                      >
                        {points.map((pt, idx) => (
                          <div
                            key={pt.day}
                            className="chart-col"
                            onMouseEnter={() => setHoveredDayIndex(idx)}
                          >
                            {hoveredDayIndex === idx && (
                              <div className="chart-tooltip">
                                {pt.day} · {formatLitres(pt.litres)} L
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                      <div className="x-labels">
                        {(chartSeries.length > 0
                          ? chartSeries.map((p) => p.day)
                          : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
                        ).map((day, idx) => (
                          <span
                            key={day}
                            className={
                              hoveredDayIndex === idx ? "active-day" : ""
                            }
                          >
                            {day}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </article>

                <article className="panel quality-panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Milk quality</h2>
                      <p>Today’s average readings</p>
                    </div>
                    <button
                      type="button"
                      className="dots"
                      onClick={() => setShowSettingsModal(true)}
                      title="Edit quality & dairy settings"
                    >
                      ···
                    </button>
                  </div>
                  <div className="quality-score">
                    <div
                      className="donut"
                      style={{
                        background: `conic-gradient(#15966f 0 ${quality.score_percent}%,#e3f0e8 ${quality.score_percent}% 100%)`,
                      }}
                    >
                      <div>
                        <strong>{quality.overall}</strong>
                        <small>Overall</small>
                      </div>
                    </div>
                  </div>
                  <div className="quality-list">
                    <div>
                      <span className="quality-name">
                        <i className="qdot fat" />
                        Average fat
                      </span>
                      <strong>{quality.avg_fat}%</strong>
                    </div>
                    <div>
                      <span className="quality-name">
                        <i className="qdot snf" />
                        Average SNF
                      </span>
                      <strong>{quality.avg_snf}%</strong>
                    </div>
                    <div>
                      <span className="quality-name">
                        <i className="qdot temp" />
                        Temperature
                      </span>
                      <strong>{quality.temperature_c}°C</strong>
                    </div>
                  </div>
                </article>
              </section>

              <section className="panel deliveries-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Recent collections</h2>
                    <p>Latest milk deliveries from your farmers</p>
                  </div>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => navigateTo("collection")}
                  >
                    View all collections <span>→</span>
                  </button>
                </div>
                <CollectionsTable
                  rows={filteredCollections.slice(0, 6)}
                  loading={loading}
                  onToggleStatus={handleToggleStatus}
                  onSelectFarmer={setSelectedFarmerId}
                  showActions={false}
                />
              </section>
            </>
          )}

          {activeTab === "collection" && (
            <section className="panel deliveries-panel">
              <div className="panel-heading wrap-head">
                <div>
                  <h2>All milk collections</h2>
                  <p>Add, edit, verify, or remove milk delivery entries</p>
                </div>
                <div className="filter-group">
                  <select
                    className="select-button"
                    value={collectionStatusFilter}
                    onChange={(e) => setCollectionStatusFilter(e.target.value)}
                  >
                    <option value="All">All status</option>
                    <option value="Verified">Verified</option>
                    <option value="Pending">Pending</option>
                  </select>
                  <select
                    className="select-button"
                    value={collectionTypeFilter}
                    onChange={(e) => setCollectionTypeFilter(e.target.value)}
                  >
                    <option value="All">All milk types</option>
                    <option value="Cow milk">Cow milk</option>
                    <option value="Buffalo milk">Buffalo milk</option>
                  </select>
                </div>
              </div>
              <CollectionsTable
                rows={filteredCollections}
                loading={loading}
                onToggleStatus={handleToggleStatus}
                onSelectFarmer={setSelectedFarmerId}
                onEdit={openEditCollectionModal}
                onDelete={handleDeleteCollection}
                showActions
              />
            </section>
          )}

          {activeTab === "farmers" && (
            <section className="panel deliveries-panel">
              <div className="panel-heading">
                <div>
                  <h2>Farmers directory</h2>
                  <p>Manage registered farmers and view delivery totals</p>
                </div>
                <button
                  type="button"
                  className="text-button"
                  onClick={openNewFarmerModal}
                >
                  ＋ Add new farmer
                </button>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>FARMER</th>
                      <th>PHONE</th>
                      <th>DELIVERIES</th>
                      <th>TOTAL MILK</th>
                      <th>TOTAL PAYOUT</th>
                      <th>STATUS</th>
                      <th>ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredFarmers.length === 0 ? (
                      <tr>
                        <td colSpan={7}>No farmers found.</td>
                      </tr>
                    ) : (
                      filteredFarmers.map((f) => (
                        <tr key={f.id}>
                          <td>
                            <button
                              type="button"
                              className="farmer-link"
                              onClick={() => setSelectedFarmerId(f.id)}
                            >
                              <div className={`avatar ${f.color}`}>
                                {f.initials}
                              </div>
                              <div>
                                <strong>{f.name}</strong>
                                <small>{f.code}</small>
                              </div>
                            </button>
                          </td>
                          <td>{f.phone || "—"}</td>
                          <td>{f.collections_count}</td>
                          <td className="bold-cell">
                            {formatLitres(f.total_litres)} L
                          </td>
                          <td className="bold-cell">
                            {formatINR(f.total_amount)}
                          </td>
                          <td>
                            <button
                              type="button"
                              className={`status status-btn ${
                                f.is_active ? "verified" : "pending"
                              }`}
                              onClick={() => handleToggleFarmerActive(f)}
                              title="Click to toggle active status"
                            >
                              <i /> {f.is_active ? "Active" : "Inactive"}
                            </button>
                          </td>
                          <td>
                            <div className="row-actions">
                              <button
                                type="button"
                                className="mini-btn"
                                onClick={() => openEditFarmerModal(f)}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="mini-btn danger"
                                onClick={() => handleDeleteFarmer(f.id)}
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {activeTab === "payments" && (
            <section className="panel deliveries-panel">
              <div className="panel-heading wrap-head">
                <div>
                  <h2>Payments & settlements</h2>
                  <p>Click any status badge to verify or mark pending</p>
                </div>
                <div className="filter-group">
                  {["All", "Pending", "Verified"].map((statusKey) => (
                    <button
                      type="button"
                      key={statusKey}
                      className={`pill-tab ${
                        paymentFilter === statusKey ? "active" : ""
                      }`}
                      onClick={() => setPaymentFilter(statusKey)}
                    >
                      {statusKey}
                    </button>
                  ))}
                </div>
              </div>
              <CollectionsTable
                rows={filteredCollections}
                loading={loading}
                onToggleStatus={handleToggleStatus}
                onSelectFarmer={setSelectedFarmerId}
                showActions={false}
              />
            </section>
          )}

          {activeTab === "reports" && (
            <div className="reports-stack">
              <section className="reports-grid">
                <article className="panel">
                  <div className="panel-heading">
                    <div>
                      <h2>By milk type</h2>
                      <p>Volume & payout breakdown</p>
                    </div>
                  </div>
                  <div className="report-list">
                    {(reports?.by_milk_type || []).map((row) => (
                      <div key={row.milk_type} className="report-row">
                        <div>
                          <strong>{row.milk_type}</strong>
                          <small>
                            {row.entries} entries · Avg fat{" "}
                            {Number(row.avg_fat || 0).toFixed(1)}%
                          </small>
                        </div>
                        <div className="report-nums">
                          <strong>{formatLitres(row.total_litres)} L</strong>
                          <small>{formatINR(row.total_amount)}</small>
                        </div>
                      </div>
                    ))}
                  </div>
                </article>

                <article className="panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Payment status summary</h2>
                      <p>Verified vs pending disbursements</p>
                    </div>
                  </div>
                  <div className="report-list">
                    {(reports?.by_status || []).map((row) => (
                      <div key={row.status} className="report-row">
                        <div>
                          <span
                            className={`status ${row.status.toLowerCase()}`}
                          >
                            <i /> {row.status}
                          </span>
                          <small>{row.entries} collections</small>
                        </div>
                        <div className="report-nums">
                          <strong>{formatINR(row.total_amount)}</strong>
                          <small>{formatLitres(row.total_litres)} L</small>
                        </div>
                      </div>
                    ))}
                  </div>
                </article>
              </section>

              <section className="panel deliveries-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Top contributing farmers</h2>
                    <p>Ranked by total milk volume supplied</p>
                  </div>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>FARMER</th>
                        <th>ENTRIES</th>
                        <th>TOTAL LITRES</th>
                        <th>TOTAL AMOUNT</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(reports?.top_farmers || []).map((tf) => (
                        <tr key={tf.id}>
                          <td>
                            <div className="farmer-cell">
                              <div className={`avatar ${tf.color}`}>
                                {tf.name
                                  .split(" ")
                                  .map((p) => p[0])
                                  .join("")
                                  .slice(0, 2)
                                  .toUpperCase()}
                              </div>
                              <div>
                                <strong>{tf.name}</strong>
                                <small>{tf.code}</small>
                              </div>
                            </div>
                          </td>
                          <td>{tf.entries}</td>
                          <td className="bold-cell">
                            {formatLitres(tf.total_litres)} L
                          </td>
                          <td className="bold-cell">
                            {formatINR(tf.total_amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          <footer>
            © 2025 {dairyName}{" "}
            <span>
              Made for better dairies <b>♥</b>
            </span>
          </footer>
        </div>
      </main>

      {showCollectionModal && (
        <div
          className="modal-backdrop"
          onClick={() => setShowCollectionModal(false)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>
                {collectionForm.id
                  ? "Edit milk collection"
                  : "Record milk collection"}
              </h3>
              <button
                type="button"
                className="close-btn"
                onClick={() => setShowCollectionModal(false)}
              >
                ×
              </button>
            </div>
            <form onSubmit={handleSaveCollection} className="modal-form">
              <label>
                Farmer
                <select
                  required
                  value={collectionForm.farmer}
                  onChange={(e) =>
                    handleCollectionFieldChange("farmer", e.target.value)
                  }
                >
                  {farmers.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.code})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Milk type
                <select
                  value={collectionForm.milk_type}
                  onChange={(e) =>
                    handleCollectionFieldChange("milk_type", e.target.value)
                  }
                >
                  <option value="Cow milk">Cow milk</option>
                  <option value="Buffalo milk">Buffalo milk</option>
                </select>
              </label>
              <div className="form-row">
                <label>
                  Quantity (L)
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    required
                    value={collectionForm.litres}
                    onChange={(e) =>
                      handleCollectionFieldChange("litres", e.target.value)
                    }
                  />
                </label>
                <label>
                  Fat (%)
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    max="15"
                    required
                    value={collectionForm.fat}
                    onChange={(e) =>
                      handleCollectionFieldChange("fat", e.target.value)
                    }
                  />
                </label>
              </div>
              <div className="form-row">
                <label>
                  Amount (₹)
                  <input
                    type="number"
                    step="1"
                    min="1"
                    required
                    value={collectionForm.amount}
                    onChange={(e) =>
                      handleCollectionFieldChange("amount", e.target.value)
                    }
                  />
                </label>
                <label>
                  Status
                  <select
                    value={collectionForm.status}
                    onChange={(e) =>
                      handleCollectionFieldChange("status", e.target.value)
                    }
                  >
                    <option value="Pending">Pending</option>
                    <option value="Verified">Verified</option>
                  </select>
                </label>
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setShowCollectionModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={submitting}
                >
                  {submitting ? "Saving..." : "Save collection"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showFarmerModal && (
        <div
          className="modal-backdrop"
          onClick={() => setShowFarmerModal(false)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>{farmerForm.id ? "Edit farmer" : "Add new farmer"}</h3>
              <button
                type="button"
                className="close-btn"
                onClick={() => setShowFarmerModal(false)}
              >
                ×
              </button>
            </div>
            <form onSubmit={handleSaveFarmer} className="modal-form">
              <label>
                Full name
                <input
                  type="text"
                  required
                  value={farmerForm.name}
                  onChange={(e) =>
                    setFarmerForm({ ...farmerForm, name: e.target.value })
                  }
                />
              </label>
              <div className="form-row">
                <label>
                  Farmer code
                  <input
                    type="text"
                    required
                    placeholder="e.g. F-125"
                    value={farmerForm.code}
                    onChange={(e) =>
                      setFarmerForm({ ...farmerForm, code: e.target.value })
                    }
                  />
                </label>
                <label>
                  Phone
                  <input
                    type="text"
                    value={farmerForm.phone}
                    onChange={(e) =>
                      setFarmerForm({ ...farmerForm, phone: e.target.value })
                    }
                  />
                </label>
              </div>
              <div className="form-row">
                <label>
                  Badge color
                  <select
                    value={farmerForm.color}
                    onChange={(e) =>
                      setFarmerForm({ ...farmerForm, color: e.target.value })
                    }
                  >
                    <option value="mint">Mint</option>
                    <option value="peach">Peach</option>
                    <option value="lavender">Lavender</option>
                    <option value="yellow">Yellow</option>
                  </select>
                </label>
                <label>
                  Status
                  <select
                    value={farmerForm.is_active ? "active" : "inactive"}
                    onChange={(e) =>
                      setFarmerForm({
                        ...farmerForm,
                        is_active: e.target.value === "active",
                      })
                    }
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </label>
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setShowFarmerModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={submitting}
                >
                  {submitting ? "Saving..." : "Save farmer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showSettingsModal && (
        <div
          className="modal-backdrop"
          onClick={() => setShowSettingsModal(false)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Profile & dairy settings</h3>
              <button
                type="button"
                className="close-btn"
                onClick={() => setShowSettingsModal(false)}
              >
                ×
              </button>
            </div>
            <form onSubmit={handleSaveSettings} className="modal-form">
              <div className="form-row">
                <label>
                  Admin name
                  <input
                    type="text"
                    required
                    value={settingsForm.admin_name}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        admin_name: e.target.value,
                      })
                    }
                  />
                </label>
                <label>
                  Role
                  <input
                    type="text"
                    required
                    value={settingsForm.admin_role}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        admin_role: e.target.value,
                      })
                    }
                  />
                </label>
              </div>
              <label>
                Dairy name
                <input
                  type="text"
                  required
                  value={settingsForm.dairy_name}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      dairy_name: e.target.value,
                    })
                  }
                />
              </label>
              <div className="form-row">
                <label>
                  Average SNF (%)
                  <input
                    type="number"
                    step="0.1"
                    value={settingsForm.avg_snf}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        avg_snf: e.target.value,
                      })
                    }
                  />
                </label>
                <label>
                  Temperature (°C)
                  <input
                    type="number"
                    step="0.1"
                    value={settingsForm.temperature_c}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        temperature_c: e.target.value,
                      })
                    }
                  />
                </label>
              </div>
              <div className="form-row">
                <label>
                  Cow rate (₹/L)
                  <input
                    type="number"
                    step="1"
                    value={settingsForm.cow_rate}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        cow_rate: e.target.value,
                      })
                    }
                  />
                </label>
                <label>
                  Buffalo rate (₹/L)
                  <input
                    type="number"
                    step="1"
                    value={settingsForm.buffalo_rate}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        buffalo_rate: e.target.value,
                      })
                    }
                  />
                </label>
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setShowSettingsModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={submitting}
                >
                  {submitting ? "Saving..." : "Save settings"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showSupportModal && (
        <div
          className="modal-backdrop"
          onClick={() => setShowSupportModal(false)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Dairy support</h3>
              <button
                type="button"
                className="close-btn"
                onClick={() => setShowSupportModal(false)}
              >
                ×
              </button>
            </div>
            <form onSubmit={handleSubmitSupport} className="modal-form">
              <label>
                Subject
                <input
                  type="text"
                  required
                  placeholder="e.g. Milk analyzer sync issue"
                  value={supportForm.subject}
                  onChange={(e) =>
                    setSupportForm({ ...supportForm, subject: e.target.value })
                  }
                />
              </label>
              <label>
                Message
                <textarea
                  rows={3}
                  required
                  placeholder="Describe what you need help with..."
                  value={supportForm.message}
                  onChange={(e) =>
                    setSupportForm({ ...supportForm, message: e.target.value })
                  }
                />
              </label>
              <div className="modal-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setShowSupportModal(false)}
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={submitting}
                >
                  {submitting ? "Sending..." : "Submit ticket"}
                </button>
              </div>
            </form>
            {tickets.length > 0 && (
              <div className="ticket-list">
                <strong>Recent support tickets</strong>
                {tickets.slice(0, 3).map((t) => (
                  <div key={t.id} className="ticket-item">
                    <span>{t.subject}</span>
                    <small>{t.status}</small>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      {selectedFarmer && (
        <div
          className="modal-backdrop"
          onClick={() => setSelectedFarmerId(null)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>
                {selectedFarmer.name} ({selectedFarmer.code})
              </h3>
              <button
                type="button"
                className="close-btn"
                onClick={() => setSelectedFarmerId(null)}
              >
                ×
              </button>
            </div>
            <div className="farmer-summary-box">
              <div className="farmer-summary-stat">
                <small>Deliveries</small>
                <strong>{selectedFarmer.collections_count}</strong>
              </div>
              <div className="farmer-summary-stat">
                <small>Total Milk</small>
                <strong>{formatLitres(selectedFarmer.total_litres)} L</strong>
              </div>
              <div className="farmer-summary-stat">
                <small>Total Payout</small>
                <strong>{formatINR(selectedFarmer.total_amount)}</strong>
              </div>
            </div>
            <div className="ticket-list">
              <strong>Recent deliveries</strong>
              {selectedFarmerCollections.length === 0 ? (
                <div className="ticket-item">
                  <span>No deliveries recorded yet.</span>
                </div>
              ) : (
                selectedFarmerCollections.slice(0, 5).map((item) => (
                  <div key={item.id} className="ticket-item">
                    <span>
                      {item.milk_type} · {item.litres} L ({item.fat}% fat)
                    </span>
                    <small>
                      {formatINR(item.amount)} · {item.status}
                    </small>
                  </div>
                ))
              )}
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setSelectedFarmerId(null)}
              >
                Close
              </button>
              <button
                type="button"
                className="primary-button"
                onClick={() => {
                  const idStr = String(selectedFarmer.id);
                  setSelectedFarmerId(null);
                  setCollectionForm({ ...EMPTY_COLLECTION_FORM, farmer: idStr });
                  setShowCollectionModal(true);
                }}
              >
                <span>＋</span> Record for {selectedFarmer.name.split(" ")[0]}
              </button>
            </div>
          </div>
        </div>
      )}

      {showInstallHelpModal && (
        <div
          className="modal-backdrop"
          onClick={() => setShowInstallHelpModal(false)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Install {dairyName} App</h3>
              <button
                type="button"
                className="close-btn"
                onClick={() => setShowInstallHelpModal(false)}
              >
                ×
              </button>
            </div>
            <div className="ticket-list" style={{ marginTop: 0, borderTop: 0, paddingTop: 0 }}>
              <div className="ticket-item">
                <span>
                  <strong>Windows / Chrome / Edge:</strong> Click the install icon (⊕) in the address bar or menu → <em>Install {dairyName}</em>.
                </span>
              </div>
              <div className="ticket-item">
                <span>
                  <strong>Android Chrome:</strong> Tap ⋮ menu → <em>Add to Home screen</em> / <em>Install app</em>.
                </span>
              </div>
              <div className="ticket-item">
                <span>
                  <strong>iPhone / Safari:</strong> Tap Share (↑) → <em>Add to Home Screen</em>.
                </span>
              </div>
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="primary-button"
                onClick={() => setShowInstallHelpModal(false)}
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}

      {notice && (
        <div className="toast-floating" role="status">
          <span className="toast-dot" />
          <span>{notice}</span>
          <button
            type="button"
            className="toast-close"
            onClick={() => setNotice("")}
            aria-label="Dismiss notification"
          >
            ×
          </button>
        </div>
      )}

      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        {[
          { key: "overview", icon: "▦", label: "Overview" },
          { key: "collection", icon: "◉", label: "Milk" },
          { key: "farmers", icon: "♙", label: "Farmers" },
          { key: "payments", icon: "₹", label: "Payments" },
          { key: "reports", icon: "▤", label: "Reports" },
        ].map((item) => (
          <button
            type="button"
            key={item.key}
            className={`mobile-nav-btn ${activeTab === item.key ? "active" : ""}`}
            onClick={() =>
              navigateTo(
                item.key,
                item.key === "payments" ? { paymentFilter: "All" } : {}
              )
            }
          >
            <span>{item.icon}</span>
            <small>{item.label}</small>
          </button>
        ))}
      </nav>
    </div>
  );
}

function CollectionsTable({
  rows,
  loading,
  onToggleStatus,
  onSelectFarmer,
  onEdit,
  onDelete,
  showActions,
}) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>FARMER</th>
            <th>MILK TYPE</th>
            <th>QUANTITY</th>
            <th>FAT</th>
            <th>AMOUNT</th>
            <th>STATUS</th>
            {showActions && <th>ACTIONS</th>}
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <tr>
              <td colSpan={showActions ? 7 : 6}>Loading collections...</td>
            </tr>
          ) : rows.length === 0 ? (
            <tr>
              <td colSpan={showActions ? 7 : 6}>No collections found.</td>
            </tr>
          ) : (
            rows.map((d) => (
              <tr key={d.id}>
                <td>
                  <button
                    type="button"
                    className="farmer-link"
                    onClick={() => onSelectFarmer?.(d.farmer)}
                  >
                    <div className={`avatar ${d.farmer_color}`}>
                      {d.farmer_initials}
                    </div>
                    <div>
                      <strong>{d.farmer_name}</strong>
                      <small>{d.farmer_code}</small>
                    </div>
                  </button>
                </td>
                <td>{d.milk_type}</td>
                <td className="bold-cell">{d.litres} L</td>
                <td>{d.fat}%</td>
                <td className="bold-cell">{formatINR(d.amount)}</td>
                <td>
                  <button
                    type="button"
                    className={`status status-btn ${d.status.toLowerCase()}`}
                    onClick={() => onToggleStatus(d)}
                    title="Click to toggle status"
                  >
                    <i /> {d.status}
                  </button>
                </td>
                {showActions && (
                  <td>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() => onEdit(d)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="mini-btn danger"
                        onClick={() => onDelete(d.id)}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
