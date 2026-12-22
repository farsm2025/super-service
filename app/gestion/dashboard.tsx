"use client";

import {useEffect, useMemo, useRef, useState} from "react";
import type {Appointment} from "@/lib/appointment-types";
import {statusLabels} from "@/lib/appointment-types";

import {RentalPeriodFields} from "../ui/rental-period-fields";
import {rentalServices,rentalVehicleId} from "@/lib/truck-rental";

type View = "day" | "week" | "month" | "year" | "list";
type ReminderState = "loading" | "off" | "on" | "working" | "blocked" | "unsupported";
const parsedDate = (value: string | Date | null | undefined) => {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};
const dateKey = (value: string | Date | null | undefined) => {
  const parsed = parsedDate(value);
  return parsed ? new Intl.DateTimeFormat("en-CA", {timeZone: "Europe/Zurich", year: "numeric", month: "2-digit", day: "2-digit"}).format(parsed) : "";
};
const formatDate = (value: string | null, options: Intl.DateTimeFormatOptions = {dateStyle: "medium", timeStyle: "short"}) => {
  const parsed = parsedDate(value);
  return parsed ? new Intl.DateTimeFormat("fr-CH", {timeZone: "Europe/Zurich", ...options}).format(parsed) : "Date à définir";
};
const localInput = (value: string | null) => {
  const parsed = parsedDate(value);
  return parsed ? new Intl.DateTimeFormat("sv-SE", {timeZone: "Europe/Zurich", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit"}).format(parsed).replace(" ", "T") : "";
};
const phoneHref = (phone: string | null | undefined) => (phone || "").replace(/[^+\d]/g, "");
const validDateOnly = (value: string | null | undefined) => /^\d{4}-\d{2}-\d{2}$/.test(value || "");
const availabilityStart = (date: string, time: string | null) => validDateOnly(date) ? `${date}T${time || "09:00"}` : "";
const availabilityLabel = (date: string, timeStart: string | null, timeEnd: string | null) => {
  if (!validDateOnly(date)) return "Date historique à vérifier";
  const parsed = parsedDate(`${date}T12:00:00Z`);
  if (!parsed) return "Date historique à vérifier";
  const day = new Intl.DateTimeFormat("fr-CH", {timeZone: "UTC", weekday: "short", day: "numeric", month: "long", year: "numeric"}).format(parsed);
  if (timeStart && timeEnd) return `${day}, de ${timeStart} à ${timeEnd}`;
  return timeStart ? `${day}, à ${timeStart}` : day;
};
const pushKey = (value: string) => {
  const padded = `${value}${"=".repeat((4 - value.length % 4) % 4)}`.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(window.atob(padded), character => character.charCodeAt(0));
};

export function Dashboard({initialAppointments, initialSelectedId}: {initialAppointments: Appointment[]; initialSelectedId?: string}) {
  const [appointments, setAppointments] = useState(initialAppointments);
  const [view, setView] = useState<View>("day");
  const [calendarDate, setCalendarDate] = useState(() => new Date());
  const [periodPickerOpen, setPeriodPickerOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [selected, setSelected] = useState<Appointment | null>(() => initialAppointments.find(item => item.id === initialSelectedId) || null);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [manual, setManual] = useState(false);
  const [notice, setNotice] = useState("");
  const [reminderState, setReminderState] = useState<ReminderState>("loading");
  const [reminderMessage, setReminderMessage] = useState("");
  const [syncStatus, setSyncStatus] = useState<"ok"|"loading"|"error"|"unexpected_empty">("ok");
  const [syncMessage, setSyncMessage] = useState("");
  const [lastSyncAt, setLastSyncAt] = useState<Date|null>(null);
  const refreshInFlight = useRef(false);
  const appointmentsRef = useRef(appointments);
  appointmentsRef.current = appointments;
  const lastRefreshAt = useRef(Date.now());

  async function refresh() {
    if (refreshInFlight.current) return;
    refreshInFlight.current = true;
    lastRefreshAt.current = Date.now();
    setSyncStatus("loading");
    setSyncMessage("");
    try {
      const response = await fetch("/api/gestion/rendez-vous", {cache: "no-store"});
      if (!response.ok) {
        throw new Error(response.status===401
          ? "Session expirée : reconnectez-vous pour retrouver le calendrier."
          : "Impossible de charger les rendez-vous (HTTP "+response.status+").");
      }
      const result = await response.json();
      if (!Array.isArray(result.appointments)) throw new Error("Réponse du calendrier invalide.");
      // Never silently replace known appointments with an unexpectedly empty response.
      if (result.appointments.length === 0 && appointmentsRef.current.length > 0) {
        setSyncStatus("unexpected_empty");
        setSyncMessage("Anomalie : le serveur renvoie 0 rendez-vous alors que l'application en affichait "+appointmentsRef.current.length+". L'ancienne liste est conservée temporairement. Vérifiez la connexion et contactez l'administrateur.");
      } else {
        setAppointments(result.appointments);
        setLastSyncAt(new Date());
        setSyncStatus("ok");
      }
    } catch (error) {
      console.error("Calendar refresh failed", error);
      setSyncStatus("error");
      setSyncMessage(error instanceof Error?error.message:"Échec de synchronisation du calendrier.");
    } finally {
      refreshInFlight.current = false;
    }
  }

  useEffect(() => {
    const reminderStatus=async():Promise<ReminderState>=>{
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || typeof Notification === "undefined")return "unsupported";
      try{
        await navigator.serviceWorker.register("/sw.js");
        const registration=await navigator.serviceWorker.ready;
        const subscription=await registration.pushManager.getSubscription();
        return subscription?"on":Notification.permission==="denied"?"blocked":"off";
      }catch{return "unsupported"}
    };
    reminderStatus().then(setReminderState);
    // Only poll while the calendar is visible; Neon can sleep when the tab is inactive.
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const onFocus = () => {
      // Avoid duplicate calls when both focus and visibilitychange fire on return.
      if (Date.now() - lastRefreshAt.current > 10000) refreshIfVisible();
    };
    const timer = window.setInterval(refreshIfVisible, 15 * 60 * 1000);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  useEffect(() => {
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    const seen = JSON.parse(sessionStorage.getItem("appointment-notifications") || "[]") as string[];
    const notify = appointments.filter(item => !seen.includes(item.id) && item.status === "new_request");
    notify.forEach(item => new Notification("Nouvelle demande SuperEquipe", {body: `${item.customerName} · ${item.requestType}`}));
    sessionStorage.setItem("appointment-notifications", JSON.stringify([...new Set([...seen, ...notify.map(item => item.id)])].slice(-100)));
  }, [appointments]);

  async function toggleReminders(){
    if(reminderState==="working"||reminderState==="loading")return;
    setReminderMessage("");
    if(reminderState==="unsupported"){
      setReminderMessage("Sur iPhone, ajoutez d’abord l’application à l’écran d’accueil. Sur Android, utilisez Chrome.");
      return;
    }
    setReminderState("working");
    try{
      const registration=await navigator.serviceWorker.ready;
      const existing=await registration.pushManager.getSubscription();
      if(existing){
        await fetch("/api/gestion/push",{method:"DELETE",headers:{"content-type":"application/json"},body:JSON.stringify({endpoint:existing.endpoint})});
        await existing.unsubscribe();
        setReminderState("off");
        setReminderMessage("Rappels désactivés sur ce téléphone.");
        return;
      }
      const permission=await Notification.requestPermission();
      if(permission!=="granted"){
        setReminderState("blocked");
        setReminderMessage("Notifications refusées. Autorisez-les dans les réglages du téléphone pour activer les rappels.");
        return;
      }
      const configuration=await fetch("/api/gestion/push",{cache:"no-store"});
      if(!configuration.ok)throw new Error("Push configuration unavailable");
      const {publicKey,testMode}=await configuration.json();
      const subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:pushKey(publicKey)});
      const response=await fetch("/api/gestion/push",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({subscription:subscription.toJSON()})});
      if(!response.ok){await subscription.unsubscribe();throw new Error("Push registration failed")}
      setReminderState("on");
      setReminderMessage(testMode?"Téléphone inscrit au test. Les rappels de test seront déclenchés après validation.":"Rappels activés : deux notifications seront envoyées, environ 24 heures puis 1 à 2 heures avant chaque rendez-vous.");
    }catch(error){
      console.error("Reminder toggle failed",error);
      setReminderState("off");
      setReminderMessage("Impossible de modifier les rappels pour le moment.");
    }
  }

  const filtered = useMemo(() => appointments.filter(item => {
    const text = `${item.customerName} ${item.customerEmail} ${item.customerPhone} ${item.reason} ${item.customerAddress}`.toLowerCase();
    return (!query || text.includes(query.toLowerCase())) && (!status || item.status === status) && (!type || item.requestType === type);
  }), [appointments, query, status, type]);
  const today = dateKey(new Date());
  const todayItems = appointments.filter(item => item.startsAt && dateKey(item.startsAt) === today);
  const filtersActive=Boolean(query||status||type);
  const automaticRequestsFilter=view==="list"&&status==="new_request"&&!query&&!type;
  function showFullCalendar(nextView:View="month") {setQuery("");setStatus("");setType("");setView(nextView);setSelectedDay(null);}
  const newCount = appointments.filter(item => item.status === "new_request").length;
  const types = [...new Set(appointments.map(item => item.requestType))].sort();

  function open(item: Appointment) {setSelected(item); setNotice("");}
  function shiftCalendar(amount: number) {
    setCalendarDate(current => {
      const next = new Date(current);
      next.setDate(1);
      if (view === "year") next.setFullYear(next.getFullYear() + amount);
      else next.setMonth(next.getMonth() + amount);
      return next;
    });
  }
  function chooseMonth(value: string) {
    const [year, month] = value.split("-").map(Number);
    if (!year || !month) return;
    setCalendarDate(new Date(year, month - 1, 1));
    setView("month");
    setPeriodPickerOpen(false);
  }
  async function move(item: Appointment, day: string) {
    if (!item.startsAt) return;
    const start = `${day}T${localInput(item.startsAt).slice(11)}`;
    const response = await fetch(`/api/gestion/rendez-vous/${item.id}`, {method: "PATCH", headers: {"content-type": "application/json"}, body: JSON.stringify({action: "propose", startsAt: start, adminNotes: item.adminNotes || ""})});
    if (response.ok) {
      const data = await response.json();
      setAppointments(current => current.map(existing => existing.id === item.id ? data.appointment : existing));
    }
  }

  return <div className="admin-app">
    <header className="admin-top"><div><span className="admin-brand">SUPEREQUIPE</span><p>Gestion des rendez-vous</p></div><div className="top-actions"><a className="carnet-nav-link" href="/gestion/carnet">📓 Carnet de devis</a><a className="carnet-nav-link" href="/gestion/heures">◷ Personnel / Heures</a><button className={`notification-button reminder-${reminderState}`} onClick={toggleReminders} aria-pressed={reminderState==="on"} disabled={reminderState==="working"||reminderState==="loading"} title={reminderState==="on"?"Désactiver les rappels":"Activer les rappels"}><span aria-hidden="true">{reminderState==="on"?"🔔":"🔕"}</span><small>{reminderState==="on"?"Rappels actifs":"Rappels inactifs"}</small></button><form action="/api/gestion/auth/logout" method="post"><button className="admin-ghost">Déconnexion</button></form></div></header>
    <main className="admin-main">
      {reminderMessage&&<p className={`reminder-message ${reminderState==="on"?"success":""}`} role="status">{reminderMessage}</p>}
      <section className="today-hero"><div><p className="admin-kicker">Aujourd’hui</p><h1>{todayItems.length} rendez-vous</h1><p>{appointments.length} rendez-vous enregistrés au total · {newCount} demande(s) nouvelle(s)</p></div><button className="admin-primary" onClick={() => setManual(true)}>＋ Ajouter</button></section>
      <section className={"calendar-sync"+(syncStatus==="error"||syncStatus==="unexpected_empty"?" calendar-sync-error":"")} role="status" aria-live="polite">
        <div><strong>{syncStatus==="loading"?"Actualisation en cours…":syncStatus==="ok"?"Calendrier chargé":syncStatus==="unexpected_empty"?"Attention : données à vérifier":"Calendrier non actualisé"}</strong>
          <span> · {appointments.length} rendez-vous dans l'affichage{lastSyncAt?" · synchronisé à "+lastSyncAt.toLocaleTimeString("fr-CH",{hour:"2-digit",minute:"2-digit"}):""}</span>
          {syncMessage&&<p>{syncMessage}</p>}
        </div>
        <button type="button" onClick={()=>void refresh()} disabled={syncStatus==="loading"}>Actualiser</button>
      </section>
      {filtersActive&&!automaticRequestsFilter&&<div className="calendar-filter-alert"><span>Des filtres masquent certains rendez-vous ({filtered.length} affichés sur {appointments.length}).</span><button type="button" onClick={()=>{setQuery("");setStatus("");setType("");}}>Afficher tous les rendez-vous</button></div>}
      <section className="admin-tools"><input aria-label="Rechercher" placeholder="Rechercher un client, téléphone, adresse…" value={query} onChange={event => setQuery(event.target.value)}/><select aria-label="Filtrer par statut" value={status} onChange={event => setStatus(event.target.value)}><option value="">Tous les statuts</option>{Object.entries(statusLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select><select aria-label="Filtrer par type" value={type} onChange={event => setType(event.target.value)}><option value="">Tous les types</option>{types.map(value => <option value={value} key={value}>{value}</option>)}</select></section>
      <nav className="view-tabs" aria-label="Vue calendrier">{(["day", "week", "month", "year"] as View[]).map(value => <button key={value} className={view === value ? "active" : ""} onClick={() => showFullCalendar(value)}>{{day: "Jour", week: "Semaine", month: "Mois", year: "Année", list: "Liste"}[value]}</button>)}</nav>
      {(view === "month" || view === "year") && <section className="calendar-navigation" aria-label="Navigation du calendrier">
        <button className="calendar-today" onClick={() => {setCalendarDate(new Date()); showFullCalendar("month");}}>Aujourd’hui</button>
        <div className="calendar-period-navigation">
          <button className="calendar-arrow" aria-label={view === "year" ? "Année précédente" : "Mois précédent"} onClick={() => shiftCalendar(-1)}>‹</button>
          <div className="calendar-period-picker">
            <button className="calendar-period-title" aria-expanded={periodPickerOpen} onClick={() => setPeriodPickerOpen(opened => !opened)}>{view === "year" ? calendarDate.getFullYear() : formatDate(calendarDate.toISOString(), {month: "long", year: "numeric"})}<span aria-hidden="true">⌄</span></button>
            {periodPickerOpen && <div className="calendar-picker-popover"><label>Choisir un mois<input type="month" value={`${calendarDate.getFullYear()}-${String(calendarDate.getMonth() + 1).padStart(2, "0")}`} onChange={event => chooseMonth(event.target.value)}/></label></div>}
          </div>
          <button className="calendar-arrow" aria-label={view === "year" ? "Année suivante" : "Mois suivant"} onClick={() => shiftCalendar(1)}>›</button>
        </div>
        <button className={view === "year" ? "calendar-year active" : "calendar-year"} onClick={() => setView(view === "year" ? "month" : "year")}>{view === "year" ? "Voir le mois" : "Voir l’année"}</button>
      </section>}
      <CalendarContent view={view} calendarDate={calendarDate} appointments={filtered} onOpen={open} onMove={move} onSelectDay={setSelectedDay} onSelectMonth={month => {setCalendarDate(month); setView("month");}} onSwipe={shiftCalendar}/>
    </main>
    <footer className="admin-bottom"><button className={view === "day" ? "active" : ""} onClick={() => showFullCalendar("day")}><span>⌂</span>Accueil</button><button className={view === "week" || view === "month" || view === "year" ? "active" : ""} onClick={() => showFullCalendar("month")}><span>▦</span>Calendrier</button><button className={view === "list" ? "active" : ""} onClick={() => {setQuery("");setType("");setStatus("new_request");setView("list");}}><span className="counter-icon">◎{newCount > 0 && <b>{newCount}</b>}</span>Demandes</button><button onClick={() => setManual(true)}><span>＋</span>Ajouter</button></footer>
    {selectedDay && <DayAppointmentsPanel day={selectedDay} appointments={filtered} onClose={() => setSelectedDay(null)} onOpen={item => {setSelectedDay(null); open(item);}}/>}
    {selected && <AppointmentPanel key={selected.id} appointment={selected} onClose={() => setSelected(null)} onSaved={item => {setAppointments(current => current.map(existing => existing.id === item.id ? item : existing)); setSelected(null); setSelectedDay(null);}} onDeleted={() => {setAppointments(current => current.filter(item => item.id !== selected.id)); setSelected(null); setSelectedDay(null);}} notice={notice} setNotice={setNotice}/>}
    {manual && <ManualForm onClose={() => setManual(false)} onCreated={item => {setAppointments(current => [item, ...current]); setManual(false);}}/>}
  </div>;
}

function CalendarContent({view, calendarDate, appointments, onOpen, onMove, onSelectDay, onSelectMonth, onSwipe}: {view: View; calendarDate: Date; appointments: Appointment[]; onOpen: (item: Appointment) => void; onMove: (item: Appointment, day: string) => void; onSelectDay: (day: string) => void; onSelectMonth: (month: Date) => void; onSwipe: (amount: number) => void}) {
  const today = new Date();
  const touchStart = useRef<{x: number; y: number} | null>(null);
  const swipeHandlers = {
    onTouchStart: (event: React.TouchEvent) => {const touch = event.touches[0]; touchStart.current = {x: touch.clientX, y: touch.clientY};},
    onTouchEnd: (event: React.TouchEvent) => {
      const start = touchStart.current; const touch = event.changedTouches[0]; touchStart.current = null;
      if (!start || !touch) return;
      const distanceX = touch.clientX - start.x; const distanceY = touch.clientY - start.y;
      if (Math.abs(distanceX) > 55 && Math.abs(distanceX) > Math.abs(distanceY) * 1.4) onSwipe(distanceX < 0 ? 1 : -1);
    }
  };
  if (view === "day") return <AppointmentList title="Rendez-vous du jour" items={appointments.filter(item => item.startsAt && dateKey(item.startsAt) === dateKey(today))} onOpen={onOpen}/>;
  if (view === "list") return <AppointmentList title="Nouvelles demandes à traiter" items={appointments} onOpen={onOpen}/>;
  if (view === "week") {
    const monday = new Date(today); monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
    const days = Array.from({length: 7}, (_, index) => {const day = new Date(monday); day.setDate(monday.getDate() + index); return day;});
    return <section className="week-grid">{days.map(day => <div className={dateKey(day) === dateKey(today) ? "week-day current" : "week-day"} key={dateKey(day)} onDragOver={event => event.preventDefault()} onDrop={event => {const item = appointments.find(value => value.id === event.dataTransfer.getData("text/appointment")); if (item) onMove(item, dateKey(day));}}><h3>{formatDate(day.toISOString(), {weekday: "short", day: "numeric"})}</h3>{appointments.filter(item => item.startsAt && dateKey(item.startsAt) === dateKey(day)).map(item => <button draggable onDragStart={event => event.dataTransfer.setData("text/appointment", item.id)} className={`mini-event status-${item.status}`} key={item.id} onClick={() => onOpen(item)}><strong>{formatDate(item.startsAt, {hour: "2-digit", minute: "2-digit"})}</strong>{item.customerName}</button>)}</div>)}</section>;
  }
  if (view === "year") return <section className="year-calendar" {...swipeHandlers}><p className="calendar-swipe-help">Glissez horizontalement pour changer d’année.</p><div className="year-grid">{Array.from({length: 12}, (_, monthIndex) => {
    const month = new Date(calendarDate.getFullYear(), monthIndex, 1); const monthEnd = new Date(calendarDate.getFullYear(), monthIndex + 1, 0).getDate();
    const firstWeekday = (month.getDay() + 6) % 7; const monthPrefix = `${calendarDate.getFullYear()}-${String(monthIndex + 1).padStart(2, "0")}`; const monthAppointments = appointments.filter(item => item.startsAt && dateKey(item.startsAt).startsWith(monthPrefix));
    return <button className="year-month" key={monthIndex} onClick={() => onSelectMonth(month)}><span className="year-month-title">{formatDate(month.toISOString(), {month: "long"})}</span><small>{monthAppointments.length} rendez-vous</small><span className="year-mini-week">{["L", "M", "M", "J", "V", "S", "D"].map((day, index) => <span key={`${day}-${index}`}>{day}</span>)}</span><span className="year-mini-days">{Array.from({length: firstWeekday}, (_, index) => <i key={`empty-${index}`}/>)}{Array.from({length: monthEnd}, (_, index) => {const day = index + 1; const hasAppointment = monthAppointments.some(item => item.startsAt && Number(dateKey(item.startsAt).slice(8, 10)) === day); return <i className={hasAppointment ? "has-appointment" : ""} key={day}>{day}</i>;})}</span></button>;
  })}</div></section>;
  const first = new Date(calendarDate.getFullYear(), calendarDate.getMonth(), 1); const offset = (first.getDay() + 6) % 7; const start = new Date(first); start.setDate(1 - offset);
  const days = Array.from({length: 42}, (_, index) => {const day = new Date(start); day.setDate(start.getDate() + index); return day;});
  return <section className="month-calendar" {...swipeHandlers}><p className="month-help">Touchez une date pour voir ses rendez-vous. Sur téléphone, glissez pour changer de mois.</p><div className="month-grid">{["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map(label => <b className="weekday" key={label}>{label}</b>)}{days.map(day => {
    const dayId = dateKey(day); const events = appointments.filter(item => item.startsAt && dateKey(item.startsAt) === dayId);
    return <div className={`month-day ${day.getMonth() !== calendarDate.getMonth() ? "muted" : ""} ${dayId === dateKey(today) ? "current" : ""}`} key={dayId} role="button" tabIndex={0} aria-label={`${formatDate(day.toISOString(), {weekday: "long", day: "numeric", month: "long"})}, ${events.length} rendez-vous`} onClick={() => onSelectDay(dayId)} onKeyDown={event => {if (event.key === "Enter" || event.key === " ") {event.preventDefault(); onSelectDay(dayId);}}} onDragOver={event => event.preventDefault()} onDrop={event => {event.stopPropagation(); const item = appointments.find(value => value.id === event.dataTransfer.getData("text/appointment")); if (item) onMove(item, dayId);}}><span>{day.getDate()}</span>{events.slice(0, 3).map(item => <button className={`month-event status-${item.status}`} draggable onDragStart={event => event.dataTransfer.setData("text/appointment", item.id)} key={item.id} onClick={event => {event.stopPropagation(); onOpen(item);}} title={item.customerName}>{item.customerName}</button>)}{events.length > 3 && <small>+{events.length - 3}</small>}</div>;
  })}</div></section>;
}

function DayAppointmentsPanel({day, appointments, onClose, onOpen}: {day: string; appointments: Appointment[]; onClose: () => void; onOpen: (item: Appointment) => void}) {
  const items = appointments.filter(item => item.startsAt && dateKey(item.startsAt) === day);
  const title = new Intl.DateTimeFormat("fr-CH", {timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric"}).format(new Date(`${day}T12:00:00Z`));
  return <div className="panel-backdrop" onMouseDown={event => {if (event.target === event.currentTarget) onClose();}}><aside className="detail-panel day-panel"><button className="panel-close" onClick={onClose}>×</button><p className="admin-kicker">Journée sélectionnée</p><h2>{title}</h2><p className="day-panel-help">Sélectionnez un rendez-vous pour le modifier ou le supprimer.</p><AppointmentList title="Rendez-vous" items={items} onOpen={onOpen}/></aside></div>;
}

function AppointmentList({title, items, onOpen}: {title: string; items: Appointment[]; onOpen: (item: Appointment) => void}) {
  return <section><div className="section-heading"><h2>{title}</h2><span>{items.length}</span></div><div className="appointment-list">{items.length === 0 ? <div className="empty-state">Aucun rendez-vous dans cette vue.</div> : items.map(item => <article className="appointment-card" key={item.id}><button className="card-main" onClick={() => onOpen(item)}><span className={`status-dot status-${item.status}`}/><span><strong>{item.customerName}</strong><small>{item.requestType} · {item.reason}</small><small>{item.startsAt ? formatDate(item.startsAt) : `Souhaité le ${item.preferredDate}${item.preferredTimeStart ? ` à ${item.preferredTimeStart}` : ""}`}</small></span><em>{statusLabels[item.status]}</em></button><div className="quick-actions"><a href={`tel:${phoneHref(item.customerPhone)}`}>Appeler</a><a href={`https://wa.me/${phoneHref(item.customerPhone).replace("+", "")}`} target="_blank">WhatsApp</a>{item.status === "new_request" && <button onClick={() => onOpen(item)}>Traiter</button>}</div></article>)}</div></section>;
}

function AppointmentPanel({appointment, onClose, onSaved, onDeleted, notice, setNotice}: {appointment: Appointment; onClose: () => void; onSaved: (item: Appointment) => void; onDeleted: () => void; notice: string; setNotice: (value: string) => void}) {
  const [customerName, setCustomerName] = useState(appointment.customerName); const [customerEmail, setCustomerEmail] = useState(appointment.customerEmail); const [customerPhone, setCustomerPhone] = useState(appointment.customerPhone); const [customerAddress, setCustomerAddress] = useState(appointment.customerAddress); const [requestType, setRequestType] = useState(appointment.requestType); const [reason, setReason] = useState(appointment.reason);
  const [start, setStart] = useState(localInput(appointment.startsAt) || availabilityStart(appointment.preferredDate, appointment.preferredTimeStart)); const [notes, setNotes] = useState(appointment.adminNotes || ""); const [saving, setSaving] = useState(false); const [showProposal, setShowProposal] = useState(false);
  const [rentalStartsAt, setRentalStartsAt] = useState(localInput(appointment.rentalStartsAt));
  const [rentalEndsAt, setRentalEndsAt] = useState(localInput(appointment.rentalEndsAt));
  async function act(action: string, selectedStart?: string) {
    setSaving(true); setNotice("");
    const response = await fetch(`/api/gestion/rendez-vous/${appointment.id}`, {method: "PATCH", headers: {"content-type": "application/json"}, body: JSON.stringify({action, startsAt: selectedStart, adminNotes: notes, customerName, customerEmail, customerPhone, customerAddress, requestType, reason, rentalStartsAt, rentalEndsAt})});
    const data = await response.json(); setSaving(false);
    if (response.ok) {
      if (selectedStart) setStart(selectedStart); setShowProposal(false); onSaved(data.appointment);
      const messages: Record<string, string> = {accept: "Rendez-vous confirmé et client informé.", propose: "Nouvelle date proposée et client informé.", reject: "Demande refusée et client informé.", cancel: "Rendez-vous annulé et client informé.", save: "Modifications enregistrées."};
      setNotice(data.emailSent === false ? "Enregistré, mais l’e-mail au client n’a pas pu être envoyé." : messages[action] || "Modification enregistrée.");
    } else setNotice(data.error || "Impossible d’enregistrer");
  }
  async function remove() {
    if (!window.confirm(`Supprimer définitivement le rendez-vous de ${customerName} ?`)) return;
    setSaving(true); setNotice(""); const response = await fetch(`/api/gestion/rendez-vous/${appointment.id}`, {method: "DELETE"}); const data = await response.json().catch(() => ({})); setSaving(false);
    if (response.ok) onDeleted(); else setNotice(data.error || "Suppression impossible");
  }
  const isNewClientRequest = appointment.source === "client" && appointment.status === "new_request";
  const firstStart = availabilityStart(appointment.preferredDate, appointment.preferredTimeStart);
  return <div className="panel-backdrop" onMouseDown={event => {if (event.target === event.currentTarget) onClose();}}><aside className="detail-panel"><button className="panel-close" onClick={onClose}>×</button><span className={`status-pill status-${appointment.status}`}>{statusLabels[appointment.status]}</span><h2>{customerName}</h2><p className="detail-reason">{requestType} — {reason}</p><div className="contact-buttons"><a href={`tel:${phoneHref(customerPhone)}`}>☎ Appeler</a><a href={`https://wa.me/${phoneHref(customerPhone).replace("+", "")}`} target="_blank">WhatsApp</a><a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(customerAddress)}`} target="_blank">Itinéraire</a></div><dl><dt>Date souhaitée</dt><dd>{availabilityLabel(appointment.preferredDate, appointment.preferredTimeStart, null)}</dd><dt>Origine</dt><dd>{appointment.source === "client" ? "Demande client" : "Ajout manuel"}</dd></dl>
    {isNewClientRequest && <section className="availability-actions" aria-labelledby="availability-title"><h3 id="availability-title">Valider la demande</h3><button className="availability-choice" disabled={saving || !firstStart} onClick={() => act("accept", firstStart)}><strong>Valider le rendez-vous</strong><span>{availabilityLabel(appointment.preferredDate, appointment.preferredTimeStart, null)}</span></button></section>}
    {appointment.status === "awaiting_customer" && <p className="proposal-pending">Ce créneau est réservé provisoirement et affiché en orange dans le calendrier jusqu’à la réponse du client.</p>}
    <section className="editable-details" aria-labelledby="details-title"><h3 id="details-title">Informations du rendez-vous</h3><label>Nom et prénom<input value={customerName} onChange={event => setCustomerName(event.target.value)}/></label><label>E-mail<input type="email" value={customerEmail} onChange={event => setCustomerEmail(event.target.value)}/></label><label>Téléphone<input value={customerPhone} onChange={event => setCustomerPhone(event.target.value)}/></label><label>Adresse<input value={customerAddress} onChange={event => setCustomerAddress(event.target.value)}/></label><label>Type<select value={requestType} onChange={event => setRequestType(event.target.value)}><option value="visite">Visite</option><option value="demenagement">Déménagement</option><option value="nettoyage">Nettoyage</option><option value="travaux">Travaux</option><option value="livraison">Livraison</option><option value="debarras">Débarras</option><option value="autre">Autre</option><optgroup label="Location de camion">{rentalServices.map(service=><option key={service.label} value={service.label}>{service.label}</option>)}</optgroup></select></label>{rentalVehicleId(requestType)&&<RentalPeriodFields start={rentalStartsAt} end={rentalEndsAt} onStartChange={setRentalStartsAt} onEndChange={setRentalEndsAt}/>}<label>Motif<textarea rows={3} value={reason} onChange={event => setReason(event.target.value)}/></label></section>
    {showProposal && <section className="proposal-editor"><h3>Proposer une nouvelle date</h3><p>Le client recevra un e-mail avec un bouton pour accepter ce créneau.</p><label>Nouvelle date et heure<input type="datetime-local" value={start} onChange={event => setStart(event.target.value)} required/></label><div><button className="modify" disabled={saving || !start} onClick={() => act("propose", start)}>Envoyer la proposition</button><button className="admin-ghost" disabled={saving} onClick={() => setShowProposal(false)}>Annuler</button></div></section>}
    <label>Notes internes<textarea rows={4} value={notes} onChange={event => setNotes(event.target.value)}/></label>{notice && <p className="panel-notice">{notice}</p>}<div className="decision-buttons"><button className="accept" disabled={saving} onClick={() => act("save")}>Enregistrer les informations</button><button className="modify" disabled={saving} onClick={() => setShowProposal(value => !value)}>{showProposal ? "Fermer la proposition" : "Proposer une autre date"}</button>{isNewClientRequest && <button className="danger" disabled={saving} onClick={() => act("reject")}>Refuser</button>}{appointment.status !== "cancelled" && <button className="danger ghost" disabled={saving} onClick={() => act("cancel")}>Annuler et informer le client</button>}<button className="delete-button" disabled={saving} onClick={remove}>Supprimer définitivement</button></div></aside></div>;
}

function ManualForm({onClose, onCreated}: {onClose: () => void; onCreated: (item: Appointment) => void}) {
  const [saving, setSaving] = useState(false); const [error, setError] = useState("");
  const [requestType, setRequestType] = useState("visite");
  async function submit(event: React.FormEvent<HTMLFormElement>) {event.preventDefault(); setSaving(true); const body = Object.fromEntries(new FormData(event.currentTarget)); const response = await fetch("/api/gestion/rendez-vous", {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify(body)}); const data = await response.json(); setSaving(false); if (response.ok) onCreated(data.appointment); else setError(data.error || "Création impossible");}
  return <div className="panel-backdrop"><aside className="detail-panel"><button className="panel-close" onClick={onClose}>×</button><h2>Nouveau rendez-vous</h2><form className="manual-form" onSubmit={submit}><label>Nom et prénom<input name="name" required/></label><label>E-mail<input type="email" name="email" required/></label><label>Téléphone<input name="phone" required/></label><label>Adresse<input name="address" required/></label><label>Type<select name="requestType" required value={requestType} onChange={event=>setRequestType(event.target.value)}><option value="visite">Visite</option><option value="demenagement">Déménagement</option><option value="nettoyage">Nettoyage</option><option value="travaux">Travaux</option><option value="livraison">Livraison</option><option value="debarras">Débarras</option><option value="autre">Autre</option><optgroup label="Location de camion">{rentalServices.map(service=><option key={service.label} value={service.label}>{service.label}</option>)}</optgroup></select></label>{rentalVehicleId(requestType)&&<RentalPeriodFields key={requestType}/>}<label>Motif<textarea name="reason" required/></label><label>Date et heure<input type="datetime-local" name="startsAt" required/></label><label>Notes internes<textarea name="adminNotes"/></label>{error && <p className="admin-error">{error}</p>}<button className="admin-primary" disabled={saving}>{saving ? "Création…" : "Créer le rendez-vous"}</button></form></aside></div>;
}
