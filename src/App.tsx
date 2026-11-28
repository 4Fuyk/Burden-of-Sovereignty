/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useUi } from './i18n/ui';
import { EventToastStack, NeighborGovPanel, ToastItem, TimeHud } from './components/EventToast';
import { dayNightPreference } from './utils/createFxMap';
import { neighborElectionsFor, resolveElection, gameDateOf, GovChangeEvent } from './utils/neighborElections';
import { KOREA_PVA_ENTRY_DATE_ISO } from './constants/globalWarData';
import { tickLiveWars } from './utils/liveWar';
import { startRebellionCivilWar, clearRebellionCivilWars } from './utils/rebellion';
import { resetTerritorialState } from './utils/territorialControl';
import { hasNoFreeElections } from './utils/regime';
import React, { useState, useEffect, useRef } from 'react';
import { Country, Party, MinisterCandidate, Coalition, GameDifficulty, ScenarioYear, CivilWarFaction, getCountryMode } from './types';
import { PLAYABLE_COUNTRIES } from './constants/countries';
import { getRealPartiesForCountry, resolvePostWarTransition } from './data/civilWarCountries';
import { runForeignCountryElection, getForeignElectionsForTurn, ForeignElectionResult, FOREIGN_ELECTION_PROFILES } from './utils/foreignElections';
import { ALL_PRESS_QUESTIONS } from './constants/pressQuestions';
import { ThemeToggle } from './components/ThemeToggle';
import { StartScreen } from './components/StartScreen';
import { WorldMap } from './components/WorldMap';
import { PartyCreator } from './components/PartyCreator';
import { FactionSelectView } from './components/FactionSelectView';
import { CampaignView } from './components/CampaignView';
import { ParliamentView } from './components/ParliamentView';
import { CongressView } from './components/CongressView';
import { FinanceView } from './components/FinanceView';
import { ElectionSimulator } from './components/ElectionSimulator';
import { PartyCongressView } from './components/PartyCongressView';
import { TacticalBattleView } from './components/TacticalBattleView';
import { TacticalOperationsMap } from './components/TacticalOperationsMap';
import { CivilWarBattleMap } from './components/CivilWarBattleMap';
import { CabinetView } from './components/CabinetView';
import { DiplomacyView } from './components/DiplomacyView';
import { GovernanceView } from './components/GovernanceView';
import { CivicWatchdogView } from './components/CivicWatchdogView';
import { MilitaryView } from './components/MilitaryView';
import { StateEventsView } from './components/StateEventsView';
import { EventModal } from './components/EventModal';
import { SettingsModal } from './components/SettingsModal';
import { STATE_CRISIS_BANK } from './constants/crisisEvents';
import { OngoingSituation, StateCrisisEvent, DynamicGameEvent, GameEventChoice, ResolvedEventLog } from './types';
import { evaluateEventTrigger, executeEventChoice } from './services/eventEngine';
import { GlobalWar, getInitialGlobalWars, getInitialDiplomaticRelations, INITIAL_GLOBAL_WARS, KOREAN_WAR_TRIGGER_DATE } from './constants/globalWarData';
import { 
  Landmark, Megaphone, Users, Award, Calendar, 
  Coins, HelpCircle, RefreshCw, LogOut, CheckCircle, Info, X, Play, Pause, FastForward, Swords,
  Volume2, VolumeX, Briefcase, Globe, TrendingUp, ShieldAlert, Scale, UserX, AlertTriangle, ShieldCheck, Shield, Home,
  Flame, Zap, Clock, Activity, MapPin, Compass, Sparkles, Crosshair, History, Lock
} from 'lucide-react';
import { isMuted, setMuted, playSound } from './lib/sounds';
import { syncRegionOwnersAndMayors } from './utils/mayorUtils';
import { validatePlayableCountriesMaps } from './data/mapRegistry';
import { setRegionController } from './utils/territorialControl';
import { getAuthorityPermissions, AuthorityPermissions } from './utils/authorityPermissions';

const getDynamicIRLNews = (countryId: string | undefined, isRuling: boolean, playerPartyName?: string) => {
  const globalNews = [
    "🌐 GLOBAL FOCUS: Central banks around the world signal interest rate cuts as global inflation begins to cool.",
    "⚡ TECH MONITOR: Artificial Intelligence regulations (AI Act) take full effect, prompting tech hubs to restructure compliance.",
    "📣 ENVIRONMENT WATCH: Climate summits raise pressure on sovereign states to phase out thermal coal and triple renewable capacity.",
    "📈 MARKET REPORT: Nasdaq and Nikkei hit fresh record highs amid strong semiconductor demand and tech earnings.",
    "🛡️ DEFENSE LOG: Naval exercises in international waters reinforce maritime shipping route security protocols."
  ];

  if (!countryId) {
    return globalNews;
  }

  const countrySpecific: Record<string, string[]> = {
    TR: [
      "🇹🇷 CENTRAL BANK REPORT: The Central Bank announced its interest rate decision; tight monetary policy continues in the fight against inflation.",
      "🗳️ DOMESTIC POLITICS: New constitution debates and inter-party alliance negotiations in parliament have accelerated.",
      "🏙️ MUNICIPAL NEWS: Istanbul and Ankara municipalities are increasing budgets for urban renewal and earthquake prep.",
      "⚓ GEOPOLITICS: Energy exploration and diplomatic dialogues in the Eastern Mediterranean are being closely monitored.",
      "📊 INFLATION DATA: Monthly inflation figures announced; consumer price index changes dominate public discourse."
    ],
    US: [
      "🇺🇸 WASHINGTON BRIEF: Bipartisan Congressional committees lock horns over federal budget limits and national debt ceilings.",
      "🏛️ FEDERAL RESERVE: Chairman Powell indicates interest rates may stay 'higher for longer' depending on upcoming jobs data.",
      "🗳️ CAMPAIGN RAIL: Primary polls show tightening margins as key swing states of Pennsylvania and Wisconsin draw heavy ad spend.",
      "🛡️ BORDER SECURITY: Legislative battles intensify over foreign aid packages paired with national border enforcement funding.",
      "🚀 AEROSPACE LOG: NASA announces new schedule targets for the Artemis crewed lunar landings in collaboration with SpaceX."
    ],
    DE: [
      "🇩🇪 BERLIN REPORT: Chancellor Scholz's traffic-light coalition faces intense policy debates over budget allocations.",
      "📈 ECONOMIC FOCUS: German industrial sectors report rising export demand despite higher energy costs and supply bottlenecks.",
      "🗳️ STATE ELECTIONS: Rising support for alternative factions in eastern states prompts strategy meetings among mainstream parties.",
      "🚆 INFRALOG: Deutsche Bahn announces massive modernization investments to resolve network delays and infrastructure backlogs.",
      "🍃 ENERGIEWENDE: Federal network agency reports wind power hit a record 43% share of national electricity generation."
    ],
    GB: [
      "🇬🇧 WESTMINSTER FEED: Keir Starmer's Labour government presents new NHS funding reforms and green energy transition bills.",
      "📈 COST OF LIVING: Bank of England monitors retail spending as inflation drops back to the target 2.0% rate.",
      "🚢 HOME OFFICE: Debate intensifies in the House of Commons over immigration policies and asylum processing centers.",
      "🏙️ LOCAL GOVERNMENT: Multiple councils appeal for emergency financial assistance amid rising social care costs.",
      "🍃 ENERGY GRID: UK successfully operates for a full month without coal power, marking a historic carbon-reduction milestone."
    ],
    JP: [
      "🇯🇵 TOKYO DAILY: Prime Minister Ishiba emphasizes national defense budget hikes and wage-inflation cycle support.",
      "💴 YEN EXCHANGE: Bank of Japan monitors currency volatility as the Yen showing signs of recovery against the USD.",
      "🔌 TECH FOCUS: Massive semiconductor fabricators in Kumamoto begin pilot production runs, securing domestic chip supply.",
      "🗻 TOKYO STOCK: Nikkei 225 index fluctuates near historic levels as multinational corporations report record export revenues.",
      "🍁 SOCIAL MONITOR: Ministry of Health proposes fresh nursery subsidies and parental leave expansions to boost birth rates."
    ],
    IT: [
      "🇮🇹 ROMA FEED: Meloni's administration defends the national maritime migration plan and digital infrastructure investments.",
      "🗳️ OPPOSITION UNION: Elly Schlein (PD) and Giuseppe Conte (M5S) hold public rallies to form a unified center-left alliance.",
      "🏛️ FINANCIAL NOTE: Ministry of Finance implements the superbonus tax reform package to curb national deficit spikes.",
      "🍇 ECONOMY BAROMETER: Agribusiness and high-end fashion exports lead Italy's economic growth indicators in the Eurozone.",
      "🛶 VENICE WATCH: Conservation committees test upgraded MOSE barrier systems amid exceptional high tide warnings."
    ],
    ES: [
      "🇪🇸 MADRID MONITOR: Sanchez's cabinet faces parliamentary inquiries over the implementation of the regional amnesty bills.",
      "🗳️ OPPOSITION DRIVE: PP leader Núñez Feijóo organizes national demonstrations calling for immediate early general elections.",
      "🏖️ TOURISM REFORM: Regional governments in Barcelona and Malaga announce stricter regulations on short-term holiday rentals.",
      "🌾 CLIMATE CHALLENGE: Agriculture ministry allocates emergency irrigation funds to combat prolonged dry spells in Andalusia.",
      "🚇 TRANSIT FOCUS: Government expands free regional train travel passes to ease cost-of-living pressures for young workers."
    ],
    ID: [
      "🇮🇩 JAKARTA PRESS: President Prabowo outlines smooth transition policies focusing on infrastructure and digital education.",
      "🏗️ IKN MONITOR: Construction of the new capital city Nusantara (IKN) in Kalimantan enters its final Phase 2 rollout.",
      "🪙 TRADE RECORD: Mineral export revenues surge as nickel processing refineries in Sulawesi expand production capacity.",
      "🗳️ REGIONAL POLLS: Dynamic campaigns begin across Jakarta and West Java as candidates compete for key governorships.",
      "🌋 RISK ALERTS: Volcano monitoring agencies issue updated safety guidelines for active regions in East Java."
    ],
    IN: [
      "🇮🇳 NEW DELHI MON: Prime Minister Narendra Modi's third-term cabinet focuses on manufacturing incentives and digital public infra.",
      "📊 GDP REPORT: India remains the fastest-growing major economy, posting a 7.2% annualized growth rate.",
      "🌾 RURAL FOCUS: Agriculture minister announces updated minimum support prices (MSP) for essential monsoon crops.",
      "🛰️ ISRO LOG: Indian Space Research Organisation prepares to launch the crewless Gaganyaan test flight in late autumn.",
      "🗳️ POLL WATCH: Tight local legislative contests in Maharashtra and Haryana draw intensive campaign visits by national leaders."
    ],
    KR: [
      "🇰🇷 SEOUL BRIEF: Political deadlock continues in the National Assembly over Special Counsel investigation bills.",
      "🏥 MEDICAL CRISIS: Health ministry initiates dialogue rounds with resident doctors over medical school admission quotas.",
      "🔌 CHIP WAR: Samsung and SK Hynix announce massive joint R&D investments in the Yongin semiconductor super-cluster.",
      "👶 POPULATION TASK: Presidential committee proposes cash-allowance bundles and housing priorities for newlywed couples.",
      "🛡️ DEFENSE SHIELD: Combined military exercises conducted to reinforce readiness posture amid regional tensions."
    ],
    MX: [
      "🇲🇽 MEXICO CITY: President Claudia Sheinbaum defends the judicial reform bills ensuring popular election of magistrates.",
      "📈 NEARSHORING BOOM: Northern states of Nuevo León and Coahuila report record industrial park occupancy by auto suppliers.",
      "🌳 TREN MAYA: Federal developers complete the final southern loop, connecting major Yucatan archaeological sites.",
      "💲 PESO FLUCTUATIONS: Banco de México adjusts interest rates to maintain stable exchange rates amid US trade reviews.",
      "🛡️ SECURITY UPDATE: National Guard expands specialized highway safety patrols to protect commercial cargo trucks."
    ],
    AU: [
      "🇦🇺 CANBERRA PRESS: Albanese's administration outlines housing affordability initiatives and rental assistance programs.",
      "🛡️ AUKUS DEBATE: Defense minister details ship-building timelines and strategic technology partnerships in South Australia.",
      "📉 INTEREST RATES: RBA Governor warns of persistent service-sector inflation, keeping rate-cut expectations on hold.",
      "🪸 ECO SYSTEM: Great Barrier Reef marine authorities report positive coral recovery rates following winter surveys.",
      "🗳️ FEDERAL OUTLOOK: Coalition leader Peter Dutton targets suburban swing seats in Queensland and Western Australia."
    ]
  };

  const selectedList = countrySpecific[countryId] || globalNews;
  
  // Create a mixed feed of 4 country-specific items + 2 global items
  const mixedFeed = [
    ...selectedList.slice(0, 4),
    globalNews[Math.floor(Math.random() * globalNews.length)],
    globalNews[(Math.floor(Math.random() * globalNews.length) + 1) % globalNews.length]
  ];

  if (isRuling && playerPartyName) {
    mixedFeed.push(
      `🏛️ CABINET HIGHLIGHT: Prime Minister's office (${playerPartyName}) coordinates with parliament on upcoming reform packages.`,
      "📊 STATE STATUS: Economic feedback indicates high treasury efficiency. Voter response is monitored."
    );
  }

  return mixedFeed;
};

export default function App() {
  // Global States
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('world_political_dark_mode');
    return saved !== null ? saved === 'true' : true; // Default to immersive dark mode
  });

  const [completedCountries, setCompletedCountries] = useState<string[]>(() => {
    const saved = localStorage.getItem('completed_world_countries');
    return saved ? JSON.parse(saved) : [];
  });
  const [countryWinCounts, setCountryWinCounts] = useState<Record<string, number>>(() => {
    const saved = localStorage.getItem('country_win_counts');
    return saved ? JSON.parse(saved) : {};
  });

  const [activeScreen, setActiveScreen] = useState<'START_SCREEN' | 'MAP' | 'PARTY_CREATOR' | 'MAIN_DASHBOARD' | 'ELECTION_SIMULATOR' | 'PARTY_CONGRESS' | 'FACTION_SELECT' | 'TACTICAL_BATTLE'>('START_SCREEN');
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [settingsTab, setSettingsTab] = useState<'settings' | 'languages'>('settings');
  const [gameDifficulty, setGameDifficulty] = useState<GameDifficulty>('NORMAL');
  const [selectedScenario, setSelectedScenario] = useState<ScenarioYear>('2026');
  const [selectedCountry, setSelectedCountry] = useState<Country | null>(null);
  const [playerParty, setPlayerParty] = useState<Party | null>(null);
  const isCivilWarMode = getCountryMode(selectedCountry) === 'civilwar';
  const isHybridMode = getCountryMode(selectedCountry) === 'hybrid';
  const [campaignTurn, setCampaignTurn] = useState<number>(1); // 1 to country.campaignTurns
  const [dashboardTab, setDashboardTab] = useState<string>('CAMPAIGN');

  // Guard: Civil wars must never start in Provinces Campaign. For civilwar mode, never mount, initialize, or redirect to Provinces Campaign.
  useEffect(() => {
    if (isCivilWarMode && (dashboardTab === 'CAMPAIGN' || !['TACTICAL_BATTLE', 'FINANCE', 'DIPLOMACY'].includes(dashboardTab))) {
      setDashboardTab('TACTICAL_BATTLE');
    }
  }, [isCivilWarMode, dashboardTab]);

  const [showHowToPlay, setShowHowToPlay] = useState<boolean>(false);
  const [warningAlert, setWarningAlert] = useState<string | null>(null);
  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    onConfirm: () => void;
    onCancel?: () => void;
  } | null>(null);
  const [showElectionSuccessModal, setShowElectionSuccessModal] = useState<boolean>(false);
  const [showPressConference, setShowPressConference] = useState<boolean>(false);
  const [activePressQuestions, setActivePressQuestions] = useState<any[]>([]);
  const [pressConferenceIndex, setPressConferenceIndex] = useState<number>(0);
  const [pressTreasuryBonus, setPressTreasuryBonus] = useState<number>(0);
  const [pressFreedomBonus, setPressFreedomBonus] = useState<number>(0);
  const [pressReputationBonus, setPressReputationBonus] = useState<number>(0);

  // Sovereign Government and Diplomacy States
  const [isRuling, setIsRuling] = useState<boolean>(false);
  const [civilWarPlayerPercent, setCivilWarPlayerPercent] = useState<number>(0);

  const handleCivilWarTerritoryChange = React.useCallback((
    updatedRegions: { name: string; controlledBy: string }[],
    pct: number
  ) => {
    setCivilWarPlayerPercent(prev => (prev !== pct ? pct : prev));
    if (!updatedRegions || updatedRegions.length === 0) return;

    setSelectedCountry(prevCountry => {
      if (!prevCountry || !prevCountry.regions) return prevCountry;
      let hasChanges = false;
      const newRegions = prevCountry.regions.map(r => {
        const match = updatedRegions.find(u => 
          Boolean(r.name && u.name && (
            r.name.toLowerCase().includes(u.name.toLowerCase()) || 
            u.name.toLowerCase().includes(r.name.toLowerCase())
          ))
        );
        if (match && (r.controlledBy !== match.controlledBy || r.ownerPartyId !== match.controlledBy)) {
          hasChanges = true;
          return { ...r, controlledBy: match.controlledBy, ownerPartyId: match.controlledBy };
        }
        return r;
      });

      if (!hasChanges) return prevCountry;
      return { ...prevCountry, regions: newRegions };
    });
  }, []);

  const newsTickerItems = React.useMemo(() => {
    return getDynamicIRLNews(selectedCountry?.id, isRuling, playerParty?.name);
  }, [selectedCountry?.id, isRuling, campaignTurn, playerParty?.name]);

  const [hasReshuffledPrompt, setHasReshuffledPrompt] = useState<boolean>(false);
  const [coalitions, setCoalitions] = useState<Coalition[]>([]);
  const [electionSeats, setElectionSeats] = useState<Record<string, number> | null>(null);
  const [rulingMonthsCount, setRulingMonthsCount] = useState<number>(0);
  const [isJuniorMember, setIsJuniorMember] = useState<boolean>(false);
  const [currentEvent, setCurrentEvent] = useState<{
    title: string;
    description: string;
    options: {
      text: string;
      effect: () => void;
    }[];
  } | null>(null);

  // Active Ongoing Situations & Crisis Decisions Engine
  const [situations, setSituations] = useState<OngoingSituation[]>([]);
  const [pendingCrisis, setPendingCrisis] = useState<StateCrisisEvent | null>(null);
  const [decisionHistory, setDecisionHistory] = useState<Array<{
    date: string;
    title: string;
    choice: string;
    outcomeSummary: string;
  }>>([]);

  // Dynamic Recurring Event Engine (Domestic & Global)
  const [activeDynamicEvent, setActiveDynamicEvent] = useState<DynamicGameEvent | null>(null);
  const [turnsSinceLastEvent, setTurnsSinceLastEvent] = useState<number>(3);
  const [lastEventCategory, setLastEventCategory] = useState<string | null>(null);
  const [eventHistory, setEventHistory] = useState<ResolvedEventLog[]>(() => {
    try {
      const saved = localStorage.getItem('world_political_event_history');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [showEventHistoryModal, setShowEventHistoryModal] = useState<boolean>(false);

  useEffect(() => {
    try {
      localStorage.setItem('world_political_event_history', JSON.stringify(eventHistory));
    } catch (e) {
      console.warn('Failed to persist event history', e);
    }
  }, [eventHistory]);

  // Dev-time map verification for playable countries
  useEffect(() => {
    validatePlayableCountriesMaps(PLAYABLE_COUNTRIES);
  }, []);

  const [cabinet, setCabinet] = useState<Record<string, MinisterCandidate | null>>({});

  const [taxRates, setTaxRates] = useState({
    income: 25,
    corporate: 20,
    vat: 18,
    tariffs: 10
  });

  const [investorConfidence, setInvestorConfidence] = useState<number>(75);
  const [treasury, setTreasury] = useState<number>(1000000);
  const [inflation, setInflation] = useState<number>(3.5);
  const [freedomIndex, setFreedomIndex] = useState<number>(85);
  const [bannedParties, setBannedParties] = useState<string[]>([]);
  const [civilWarRisk, setCivilWarRisk] = useState<number>(0);
  const [internationalReputation, setInternationalReputation] = useState<number>(80);

  // Auto-play time progression & speed controls
  const [isAutoPlayingTime, setIsAutoPlayingTime] = useState<boolean>(false);   // oyun duraklatılmış başlar: oyuncu başlatır
  const [timeSpeed, setTimeSpeed] = useState<1 | 2 | 3 | 4 | 5>(3);   // 1: çok yavaş ... 5: çok hızlı (ayarlarla ortak)
  const [hudDayNight, setHudDayNight] = useState<boolean>(() => dayNightPreference());
  useEffect(() => {
    const h = (e: any) => setHudDayNight(!!e.detail);
    window.addEventListener('ptp-daynight', h);
    return () => window.removeEventListener('ptp-daynight', h);
  }, []);
  useEffect(() => { setEventOpen(false); }, [activeDynamicEvent?.id]);
  useEffect(() => { setIsAutoPlayingTime(false); }, [selectedCountry?.id, selectedScenario]);   // yeni oyun: zaman durmuş başlar
  // Gece/gündüz hızı oyun hızına bağlıdır (saniyede simülasyon-saniyesi): oyun durunca gün/gece de durur; tüm haritalar bu olayı dinler
  useEffect(() => {
    const v = isAutoPlayingTime ? ({ 1: 1440, 2: 2160, 3: 2880, 4: 5760, 5: 10800 } as const)[timeSpeed] : 0;
    (window as any).__ptpDnSpeed = v;
    window.dispatchEvent(new CustomEvent('ptp-daynight-speed', { detail: v }));
  }, [isAutoPlayingTime, timeSpeed]);
  const [eventOpen, setEventOpen] = useState<boolean>(false);   // olay penceresi kendiliğinden açılmaz
  const lastRebellionMonth = useRef<number>(-100);
  useEffect(() => { lastRebellionMonth.current = -100; }, [selectedCountry?.id, selectedScenario]);
  const [timeAdvanceMode, setTimeAdvanceMode] = useState<'FLOW' | 'MANUAL'>('FLOW');   // tur atlama kaldırıldı: yalnızca akış
  const [hasPromptedTimeMode, setHasPromptedTimeMode] = useState<boolean>(false);
  const [showTimeModeModal, setShowTimeModeModal] = useState<boolean>(false);
  const hasTriggeredColonialEvent = useRef<Record<number, boolean>>({});
  const hasTriggeredKoreanWar = useRef<boolean>(false);

  // Dynamic country ideologies and freedom indexes reflecting election & policy shifts
  const [customCountryIdeologies, setCustomCountryIdeologies] = useState<Record<string, string>>({
    TR: 'Right / Conservative-Nationalist'
  });
  const [customCountryFreedomScores, setCustomCountryFreedomScores] = useState<Record<string, number>>({});

  // Foreign Country Leaders & Ruling Parties (Real-time foreign elections system)
  const [foreignLeaders, setForeignLeaders] = useState<Record<string, { leader: string; rulingParty: string; ideology: string; portrait?: string }>>({});
  const [foreignElectionPopup, setForeignElectionPopup] = useState<ForeignElectionResult | null>(null);

  // Global Wars State seeded with real conflicts per era
  const [globalWars, setGlobalWars] = useState<GlobalWar[]>(() => getInitialGlobalWars(selectedScenario));

  const [diplomaticRelations, setDiplomaticRelations] = useState<Record<string, { status: 'Allies' | 'Alliance' | 'Defensive Pact' | 'Non-Aggression' | 'Neutral' | 'At War' | 'Sanctioned'; opinion: number }>>(() => {
    return getInitialDiplomaticRelations('2026', 'TR');
  });

  // Foreign Aid Packages for international per-turn support
  const [foreignAidPackages, setForeignAidPackages] = useState<Record<string, {
    id: string;
    countryName: string;
    status: 'ACCEPTED' | 'PENDING' | 'REJECTED';
    type: 'funds' | 'equipment' | 'divisions';
    amountPerTurn: number;
    description: string;
  }>>(() => {
    return {
      AZ: {
        id: 'AZ',
        countryName: 'Azerbaijan',
        status: 'ACCEPTED',
        type: 'funds',
        amountPerTurn: 40000,
        description: 'Allied economic and defense partnership aid'
      }
    };
  });

  const activeForeignAidTotal: number = (Object.values(foreignAidPackages) as Array<{ status: string; amountPerTurn: number }>).reduce((sum: number, pkg) => {
    return pkg.status === 'ACCEPTED' ? sum + (pkg.amountPerTurn || 0) : sum;
  }, 0);

  // Resolved Fronts & Wars state to permanently remove resolved conflicts
  const [resolvedWarIds, setResolvedWarIds] = useState<string[]>(() => {
    try {
      const s = localStorage.getItem('paths_to_power_resolved_wars');
      return s ? JSON.parse(s) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('paths_to_power_resolved_wars', JSON.stringify(resolvedWarIds));
    } catch {}
  }, [resolvedWarIds]);

  // Helper to synchronize diplomatic updates with global war state
  const handleUpdateRelations = (newRelations: Record<string, any>) => {
    setDiplomaticRelations(newRelations);

    setGlobalWars(prev => {
      let updated = [...prev];
      Object.entries(newRelations).forEach(([targetId, rel]: [string, any]) => {
        if (rel?.status === 'At War' && selectedCountry && targetId !== selectedCountry.id) {
          const exists = updated.find(w => 
            w.status === 'ACTIVE' && (
              (w.belligerentsA?.includes(selectedCountry.id) && w.belligerentsB?.includes(targetId)) ||
              (w.belligerentsB?.includes(selectedCountry.id) && w.belligerentsA?.includes(targetId))
            )
          );
          if (!exists) {
            updated.push({
              id: `WAR_${selectedCountry.id}_${targetId}_${Date.now()}`,
              name: `${selectedCountry.name} - ${targetId} Interstate War`,
              scenario: selectedScenario,
              type: 'INTERSTATE',
              belligerentsA: [selectedCountry.id],
              belligerentsB: [targetId],
              namesA: [selectedCountry.name],
              namesB: [targetId],
              startDate: `Month ${rulingMonthsCount + 1}`,
              status: 'ACTIVE',
              intensity: 'Critical',
              description: `Active frontline hostilities and military mobilization between ${selectedCountry.name} and ${targetId}.`,
              theaterLocation: `${selectedCountry.name} - ${targetId} Frontier`
            });
          }
        } else if (rel?.status !== 'At War' && selectedCountry) {
          // If peace is made, mark corresponding interstate wars as resolved
          updated = updated.map(w => {
            if (
              (w.belligerentsA?.includes(selectedCountry.id) && w.belligerentsB?.includes(targetId)) ||
              (w.belligerentsB?.includes(selectedCountry.id) && w.belligerentsA?.includes(targetId))
            ) {
              return { ...w, status: 'RESOLVED' as const };
            }
            return w;
          });
        }
      });
      return updated;
    });
  };
  const [muted, setMutedState] = useState(isMuted());

  const handleToggleMute = () => {
    const next = !muted;
    setMutedState(next);
    setMuted(next);
    if (!next) {
      playSound('click');
    }
  };

  // Sync completion tracker with localStorage
  useEffect(() => {
    localStorage.setItem('completed_world_countries', JSON.stringify(completedCountries));
  }, [completedCountries]);

  useEffect(() => {
    localStorage.setItem('country_win_counts', JSON.stringify(countryWinCounts));
  }, [countryWinCounts]);

  // Sync dark mode style settings
  useEffect(() => {
    localStorage.setItem('world_political_dark_mode', darkMode.toString());
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  // Komşu ülkelerde gerçek seçim günleri: oyun tarihi o güne gelince olay oluşur (2026 senaryosu)
  const u = useUi();
  const processedElections = useRef<Set<string>>(new Set());
  const [neighborEvents, setNeighborEvents] = useState<GovChangeEvent[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  useEffect(() => {
    processedElections.current = new Set(); setNeighborEvents([]); setToasts([]);
    if (selectedCountry) { resetTerritorialState(); clearRebellionCivilWars(); }   // yeni oyun: eski oyundan kalan bölge kontrolü, bağlı devletler ve isyan savaşı tanımları silinsin
  }, [selectedCountry?.id, selectedScenario]);
  useEffect(() => {
    if (!selectedCountry || !playerParty || selectedScenario !== '2026') return;
    const today = gameDateOf(2026, isRuling, campaignTurn, rulingMonthsCount).toISOString().slice(0, 10);
    const due = neighborElectionsFor(selectedCountry.id).filter(e => e.date <= today && !processedElections.current.has(e.id));
    if (!due.length) return;
    const evs = due.map(e => { processedElections.current.add(e.id); return resolveElection(e); });
    setNeighborEvents(prev => [...prev, ...evs]);
    const items: ToastItem[] = evs.map(ev => ({ key: `${ev.id}_${Date.now()}`, ev }));
    setToasts(prev => [...prev, ...items]);
    playSound('battle');
    items.forEach(it => setTimeout(() => setToasts(prev => prev.filter(x => x.key !== it.key)), 14000));
    setEventHistory(prev => [
      ...evs.map(ev => ({
        id: `nbr_${ev.id}`, timestamp: ev.date, scope: 'GLOBAL' as const,
        title: `${ev.flag} ${ev.country}: ${ev.changed ? 'New government' : 'Government continues'}`,
        category: 'Elections', icon: '🗳️', countryName: ev.country,
        chosenOptionText: `${ev.after.leader} (${ev.after.party})`,
        outcomeNarrative: `${ev.kind}${ev.note ? ': ' + ev.note : ''}`,
        consequencesSummary: `Ideology: ${ev.after.ideology}; Vote share: ${ev.after.voteShare != null ? +ev.after.voteShare.toFixed(2) + '%' : 'n/a'}${ev.resultStatus === 'unverified' ? ' (unverified, not officially certified)' : ''}`
      })),
      ...prev
    ]);
  }, [campaignTurn, rulingMonthsCount, isRuling, selectedCountry?.id, playerParty?.id, selectedScenario]);

  // Canlı savaş haritası: aktif savaşlarda cepheler zaman ilerledikçe kendiliğinden değişir
  useEffect(() => {
    if (!selectedCountry || !playerParty || (selectedScenario !== '2026' && selectedScenario !== '1950')) return;
    const baseYear = selectedScenario === '1950' ? 1950 : 2026;
    const dateISO = gameDateOf(baseYear, isRuling, campaignTurn, rulingMonthsCount).toISOString().slice(0, 10);
    const ups = tickLiveWars({ scenario: selectedScenario, playerCountryId: selectedCountry.id, dateISO });
    // Haritalar her tikte değişir; bildirim ve geçmiş kaydı yalnızca %5 olasılıkla yapılır (olay yağmuru olmasın).
    // Ölçüm: 3x hızda ortalama ~1-1,5 dakikada bir cephe bildirimi (2026: ~68 sn, 1950: ~101 sn).
    const WAR_NOTIFY_CHANCE = 0.05;
    if (!ups.length || Math.random() > WAR_NOTIFY_CHANCE) return;
    const items: ToastItem[] = ups.slice(0, 1).map(u2 => ({ key: `war_${u2.warKey}_${Date.now()}`,
      custom: { icon: '⚔️', title: u2.title, subtitle: `Front update · ${u2.date}`, body: u2.body } }));
    setToasts(prev => [...prev, ...items]);
    items.forEach(it => setTimeout(() => setToasts(prev => prev.filter(x => x.key !== it.key)), 9000));
    setEventHistory(prev => [...ups.map(u2 => ({
      id: `war_${u2.warKey}_${u2.date}_${Math.random().toString(36).slice(2, 6)}`, timestamp: u2.date, scope: 'GLOBAL' as const,
      title: `⚔️ ${u2.title}`, category: 'Military', icon: '⚔️', countryName: u2.title,
      chosenOptionText: 'Front line shifted', outcomeNarrative: u2.body, consequencesSummary: 'Territorial control updated on war maps'
    })), ...prev]);
  }, [campaignTurn, rulingMonthsCount, isRuling, selectedCountry?.id, playerParty?.id, selectedScenario]);

  // 1950: Çin Halk Gönüllüleri 19 Ekim 1950'de Yalu'yu geçip Kore Savaşı'na katılır
  const pvaEntered = useRef(false);
  useEffect(() => { pvaEntered.current = false; }, [selectedCountry?.id, selectedScenario]);
  useEffect(() => {
    if (selectedScenario !== '1950' || !playerParty || pvaEntered.current) return;
    const today = gameDateOf(1950, isRuling, campaignTurn, rulingMonthsCount).toISOString().slice(0, 10);
    if (today < KOREA_PVA_ENTRY_DATE_ISO) return;
    pvaEntered.current = true;
    if (selectedCountry?.id === 'CN') {   // Çin oyuncusu: Kore cephesi açılır
      setDiplomaticRelations(prev => ({ ...prev, KR: { status: 'At War', opinion: 0 }, US: { status: 'At War', opinion: 0 }, GB: { status: 'At War', opinion: 0 } }));
    }
    setGlobalWars(prev => prev.map(w => (w.id === 'WAR_KOREA_1950' && !w.belligerentsB.includes('CN'))
      ? { ...w, belligerentsB: [...w.belligerentsB, 'CN'], namesB: ['DPRK & Chinese People\u2019s Volunteers'] } : w));
    const item: ToastItem = { key: `pva_${Date.now()}`, custom: { icon: '🇨🇳', title: 'China enters the Korean War',
      subtitle: 'Korean War · 1950-10-19', body: 'The Chinese People\u2019s Volunteers, under Peng Dehuai, cross the Yalu River and join North Korea against the UN Command.' } };
    setToasts(prev => [...prev, item]);
    playSound('battle');
    setTimeout(() => setToasts(prev => prev.filter(x => x.key !== item.key)), 14000);
  }, [campaignTurn, rulingMonthsCount, isRuling, selectedScenario, playerParty?.id]);

  // Compute realistic historical / modern game date display string
  const getFormattedGameDate = () => {
    const baseYear = parseInt(selectedScenario) || 2026;
    if (isRuling) {
      const totalMonths = rulingMonthsCount || 0;
      const yr = baseYear + Math.floor(totalMonths / 12);
      const mo = totalMonths % 12;
      const d = new Date(yr, mo, 1);
      return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    } else {
      // 1 turn = 1 calendar week (7 days) starting January 10
      const d = new Date(baseYear, 0, 10);
      d.setDate(d.getDate() + ((campaignTurn - 1) * 7));
      return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
    }
  };

  // Automated time progression engine (gerçek zamanlı akış)
  useEffect(() => {
    if (!isAutoPlayingTime) return;
    if (activeScreen !== 'MAIN_DASHBOARD' || currentEvent !== null || showPressConference
        || (activeDynamicEvent && eventOpen) || pendingCrisis || confirmModal) {
      return;   // olay, kriz veya onay penceresi açıkken zaman durur
    }
    const intervalMs = ({ 1: 10000, 2: 5000, 3: 3000, 4: 1500, 5: 800 } as const)[timeSpeed];
    const timer = setInterval(() => {
      if (isRuling || isCivilWarMode) {
        handleNextMonth();
      } else {
        handleSpendTurn();
      }
    }, intervalMs);
    return () => clearInterval(timer);
  }, [isAutoPlayingTime, timeSpeed, activeScreen, currentEvent, showPressConference, activeDynamicEvent, eventOpen, pendingCrisis, confirmModal, isRuling, isCivilWarMode, campaignTurn, rulingMonthsCount, selectedCountry, playerParty]);

  // Settle country picker
  const handleSelectCountry = (country: Country) => {
    const startCampaignFlow = (targetCountry: Country) => {
      setIsRuling(false);
      setElectionSeats(null);
      setCoalitions([]); // Reset coalitions on new game start
      setCampaignTurn(1);
      setRulingMonthsCount(0);
      setCurrentEvent(null);

      // Reset starting region support configurations for the simulation run
      const preppedRegions = targetCountry.regions.map((region, index) => {
        const supports: Record<string, number> = {};
        const playerStart = 3 + Math.floor(Math.random() * 12); // Randomized player start between 3% and 14%
        supports['player_party'] = playerStart;
        
        const hasPreseeded = region.supports && Object.keys(region.supports).length > 0;
        if (hasPreseeded) {
          const remaining = 100 - playerStart;
          // Apply a per-region randomized multiplier (+/- 35%) to create highly unique support ratios for each region
          const regionalRatios: Record<string, number> = {};
          Object.entries(region.supports).forEach(([rivalId, val]) => {
            const randomFactor = 0.95 + Math.random() * 0.10; // Random factor between 0.65 and 1.35
            regionalRatios[rivalId] = val * randomFactor;
          });

          const preseededSum = Object.values(regionalRatios).reduce((sum, v) => sum + v, 0);
          Object.entries(regionalRatios).forEach(([rivalId, val]) => {
            supports[rivalId] = (val / preseededSum) * remaining;
          });
        } else {
          // Rivals share the remaining support based on their base support quotients with wider randomized variation
          const regionalRatios: Record<string, number> = {};
          targetCountry.rivals.forEach((rival) => {
            const randomFactor = 0.90 + Math.random() * 0.20; // Random factor between 0.50 and 1.50
            regionalRatios[rival.id] = rival.baseSupport * randomFactor;
          });

          const totalRivalBase = Object.values(regionalRatios).reduce((sum, v) => sum + v, 0);
          let sharedRemaining = 100 - playerStart;

          targetCountry.rivals.forEach((rival) => {
            const share = (regionalRatios[rival.id] || rival.baseSupport) / totalRivalBase;
            supports[rival.id] = share * sharedRemaining;
          });
        }

        // Normalize accurate sum to 100%
        const currentSum = Object.values(supports).reduce((s, v) => s + v, 0);
        if (Math.abs(currentSum - 100) > 0.1) {
          const factor = 100 / currentSum;
          Object.keys(supports).forEach(k => {
            supports[k] = supports[k] * factor;
          });
        }

        // Determine the rival with the highest starting support in this region on startup to set as the owner dynamically
        let highestRivalId = '';
        let maxSupport = -1;
        Object.entries(supports).forEach(([rivalId, supportVal]) => {
          if (rivalId !== 'player_party' && supportVal > maxSupport) {
            maxSupport = supportVal;
            highestRivalId = rivalId;
          }
        });

        return {
          ...region,
          supports,
          ownerPartyId: highestRivalId || region.ownerPartyId,
          campaignLevel: 0
        };
      });

      const syncedRegions = syncRegionOwnersAndMayors(preppedRegions, targetCountry.id, undefined, targetCountry.rivals);
      const initCountry = { ...targetCountry, regions: syncedRegions };
      setSelectedCountry(initCountry);
      setResolvedWarIds([]);
      hasTriggeredKoreanWar.current = false;
      hasTriggeredColonialEvent.current = {};
      setGlobalWars(getInitialGlobalWars(selectedScenario));
      setDiplomaticRelations(getInitialDiplomaticRelations(selectedScenario, targetCountry.id));
      setTurnsSinceLastEvent(3);
      setLastEventCategory(null);

      const mode = getCountryMode(initCountry);
      if (mode === 'civilwar') {
        setDashboardTab('TACTICAL_BATTLE');
        setActiveScreen('FACTION_SELECT');
      } else {
        setDashboardTab('CAMPAIGN');
        setActiveScreen('PARTY_CREATOR');
      }
    };

    startCampaignFlow(country);
  };

  // Party assembly creation callback
  const handleCreateParty = (party: Party) => {
    let updatedCountry = selectedCountry;
    let matchedRival: any = undefined;

    if (selectedCountry) {
      // Find matching rival to prevent duplicate preset parties
      matchedRival = selectedCountry.rivals.find(r => 
        r.name.toLowerCase().trim() === party.name.toLowerCase().trim() ||
        party.name.toLowerCase().trim().includes(r.id.toLowerCase().trim()) ||
        r.id.toLowerCase().trim() === party.name.toLowerCase().trim() ||
        (party.name.includes("CHP") && r.id === "CHP") ||
        (party.name.includes("AK Parti") && r.id === "AKP") ||
        (party.name.includes("DEM") && r.id === "DEM") ||
        (party.name.includes("MHP") && r.id === "MHP") ||
        (party.name.includes("Yeniden Refah") && r.id === "YRP") ||
        (party.name.includes("YRP") && r.id === "YRP") ||
        (party.name.includes("Zafer") && r.id === "ZAFER") ||
        (party.name.includes("Yeni") && r.id === "YENI") ||
        (party.name.includes("YENI") && r.id === "YENI") ||
        (party.name.includes("TİP") && r.id === "TIP") ||
        (party.name.includes("TKP") && r.id === "TKP") ||
        (party.name.includes("Saadet") && r.id === "SAADET") ||
        (party.name.includes("DEVA") && r.id === "DEVA") ||
        (party.name.includes("Gelecek") && r.id === "GELECEK") ||
        (party.name.includes("Vatan") && r.id === "VATAN") ||
        (party.name.includes("CDU") && r.id === "CDU") ||
        (party.name.includes("AfD") && r.id === "AfD") ||
        (party.name.includes("SPD") && r.id === "SPD") ||
        (party.name.includes("GRÜNE") && r.id === "GRÜNE") ||
        (party.name.includes("LINKE") && r.id === "LINKE") ||
        (party.name.includes("BSW") && r.id === "BSW") ||
        (party.name.includes("FDP") && r.id === "FDP") ||
        (party.name.includes("SSW") && r.id === "SSW") ||
        (party.name.includes("Republican Party") && r.id === "REP") ||
        (party.name.includes("Democratic Party") && r.id === "DEM_US") ||
        (party.name.includes("Libertarian Party") && r.id === "LP") ||
        (party.name.includes("Green Party") && r.id === "GP")
      );

      if (matchedRival) {
        // Swap supports from matchedRival to player_party so the player starts with their real historical support base!
        let updatedRegions = selectedCountry.regions.map(r => {
          const supports = { ...r.supports };
          const rivalVal = supports[matchedRival.id] || 0;
          const playerStartVal = supports['player_party'] || 0;

          // Merge matched rival support base into player_party
          supports['player_party'] = rivalVal + playerStartVal;
          delete supports[matchedRival.id];

          return { ...r, supports };
        });

        // Normalize supports to exactly 100%
        updatedRegions = updatedRegions.map(r => {
          const supports = { ...r.supports };
          const sum = Object.keys(supports).reduce((s, k) => s + (supports[k] || 0), 0);
          if (sum > 0 && Math.abs(sum - 100) > 0.1) {
            const scale = 100 / sum;
            Object.keys(supports).forEach(k => {
              supports[k] = parseFloat((supports[k] * scale).toFixed(2));
            });
          }
          return { ...r, supports };
        });

        const updatedRivals = selectedCountry.rivals.filter(r => r.id !== matchedRival.id);
        const syncedRegions = syncRegionOwnersAndMayors(updatedRegions, selectedCountry.id, party, updatedRivals);
        updatedCountry = {
          ...selectedCountry,
          rivals: updatedRivals,
          regions: syncedRegions
        };
        setSelectedCountry(updatedCountry);
        setIsJuniorMember(true);
      } else {
        setIsJuniorMember(false);
      }
    }

    setIsRuling(false);
    setPlayerParty(party);
    setCampaignTurn(1);

    if (matchedRival) {
      setActiveScreen('PARTY_CONGRESS');
    } else {
      setDashboardTab('CAMPAIGN');
      setActiveScreen('MAIN_DASHBOARD');
      if (!hasPromptedTimeMode) {
        setShowTimeModeModal(true);
        setHasPromptedTimeMode(true);
      }
    }
  };

  const handleSelectCivilWarFaction = (faction: CivilWarFaction) => {
    if (!selectedCountry) return;

    const factionParty: Party = {
      id: faction.id,
      name: faction.name,
      leader: faction.leader,
      ideology: (faction.ideology as any) || 'Centrist',
      symbol: faction.isGovernment ? 'Building' : 'Shield',
      color: faction.color,
      influence: faction.strength,
      budget: 650000,
      members: Math.round((faction.strength / 100) * 120000),
      traits: {
        charisma: 75,
        eloquence: 70,
        organization: 80,
        strategy: 85
      }
    };

    // Territorial warfare is isolated to War Frontline; do not overwrite electoral ownerPartyId with military factions
    const updatedRegions = selectedCountry.regions.map(r => {
      const isControlled = (faction.controlledRegions || []).some(cr => 
        Boolean(cr && r.name && (
          r.name.toLowerCase().includes(cr.toLowerCase()) || cr.toLowerCase().includes(r.name.toLowerCase())
        ))
      );
      return {
        ...r,
        controlledBy: isControlled ? faction.id : undefined,
      };
    });

    const updatedCountry = { ...selectedCountry, regions: updatedRegions };
    setSelectedCountry(updatedCountry);
    setPlayerParty(factionParty);
    setIsRuling(Boolean(faction.isGovernment));
    setIsJuniorMember(false);
    setDashboardTab('TACTICAL_BATTLE');
    setActiveScreen('MAIN_DASHBOARD');
  };

  const handleTransitionCivilWarToElectoral = () => {
    if (!selectedCountry || !playerParty) return;
    playSound('win');
    const { updatedCountry, updatedPlayerParty } = resolvePostWarTransition(selectedCountry, playerParty.id);
    setSelectedCountry(updatedCountry);
    setPlayerParty(updatedPlayerParty);
    setIsRuling(true);
    // Bu iç savaş bitti: sonraki isyanlar eski iç savaş olarak açılmasın
    setResolvedWarIds(prev => Array.from(new Set([...prev, 'CIVIL_WAR', `CIVIL_WAR_${selectedCountry.id}`, selectedCountry.id])));
    setConfirmModal({
      title: 'CONSTITUTIONAL SOVEREIGNTY RESTORED',
      message: `Strategic victory! By securing overwhelming territorial control over ${selectedCountry.name}, your administration has officially reconstituted constitutional democracy. Armed factions have been dissolved, "${updatedPlayerParty.name}" is registered as the governing political party, and nationwide democratic parliamentary elections are now unlocked!`,
      confirmText: 'Enter Constitutional Era',
      onConfirm: () => {
        setConfirmModal(null);
        setDashboardTab('PARLIAMENT');
      }
    });
  };

  const handleWinCongress = (leaderChoice: 'own' | 'figurehead', newLeaderName: string, pollingShift: number) => {
    if (!selectedCountry || !playerParty) return;

    // Update player party leader
    const updatedParty: Party = {
      ...playerParty,
      leader: newLeaderName,
    };
    if (leaderChoice === 'own') {
      updatedParty.photo = ''; // Reset photo for custom face
    }
    setPlayerParty(updatedParty);

    // Calculate old support percentage (Y%) before shift
    const totalRegions = selectedCountry.regions.length;
    const oldAvgSupport = selectedCountry.regions.reduce((acc, r) => acc + (r.supports[playerParty.id] || 0), 0) / totalRegions;

    // Apply the shift to all regions
    const updatedRegions = selectedCountry.regions.map(r => {
      const supports = { ...r.supports };
      const currentSupport = supports[playerParty.id] || 0;
      // Shift support in this region
      const targetSupport = Math.min(95, Math.max(1, currentSupport + pollingShift));
      supports[playerParty.id] = targetSupport;

      // Adjust other rivals proportionally to maintain 100%
      const otherParties = Object.keys(supports).filter(id => id !== playerParty.id);
      const otherSum = otherParties.reduce((sum, id) => sum + (supports[id] || 0), 0);
      const neededOtherSum = 100 - targetSupport;

      if (otherSum > 0) {
        const factor = neededOtherSum / otherSum;
        otherParties.forEach(id => {
          supports[id] = parseFloat((supports[id] * factor).toFixed(2));
        });
      }

      // Final normalization check
      const sum = Object.keys(supports).reduce((s, k) => s + (supports[k] || 0), 0);
      if (Math.abs(sum - 100) > 0.05) {
        const scale = 100 / sum;
        Object.keys(supports).forEach(k => {
          supports[k] = parseFloat((supports[k] * scale).toFixed(2));
        });
      }

      return { ...r, supports };
    });

    const newAvgSupport = updatedRegions.reduce((acc, r) => acc + (r.supports[playerParty.id] || 0), 0) / totalRegions;

    // Set updated country
    setSelectedCountry({
      ...selectedCountry,
      regions: updatedRegions
    });

    // Mark as no longer junior member since we have won the congress
    setIsJuniorMember(false);
    setDashboardTab('CAMPAIGN');
    setActiveScreen('MAIN_DASHBOARD');
    if (!hasPromptedTimeMode) {
      setShowTimeModeModal(true);
      setHasPromptedTimeMode(true);
    }

    // Trigger state governance alert or news report event for the polling shift
    setCurrentEvent({
      title: 'CONGRESS POLL SHIFT NEWS',
      description: `Following the dramatic leadership transition at the ${playerParty.name} Extraordinary Congress, political pollsters have updated their indexes. Following former leader's departure, polls show ${playerParty.name} at ${newAvgSupport.toFixed(1)}% nationwide support (was ${oldAvgSupport.toFixed(1)}%).`,
      options: [
        {
          text: 'We will rebuild and conquer the general election!',
          effect: () => {}
        }
      ]
    });
  };

  const handleWinLeadership = () => {
    setIsJuniorMember(false);
    setDashboardTab('CAMPAIGN');
  };

  const getNextElectionCountdown = () => {
    if (!selectedCountry) return "";
    const total = selectedCountry.electionCycleYears * 12;
    const remaining = total - rulingMonthsCount;
    if (remaining <= 0) return "Election day is now!";
    const yrs = Math.floor(remaining / 12);
    const mos = remaining % 12;
    let str = "";
    if (yrs > 0) str += `${yrs} year${yrs > 1 ? 's' : ''} `;
    if (mos > 0) str += `${mos} month${mos > 1 ? 's' : ''} `;
    return `${str.trim()} left`;
  };

  const triggerForeignElectionsCheck = (turnNumber: number) => {
    if (!selectedCountry) return;
    const scheduledCountries = getForeignElectionsForTurn(turnNumber, selectedCountry.id);
    for (const cid of scheduledCountries) {
      const currentData = foreignLeaders[cid];
      const profile = FOREIGN_ELECTION_PROFILES[cid];
      if (!profile) continue;

      const currentLeaderName = currentData?.leader || profile.candidates[0].name;
      const currentPartyName = currentData?.rulingParty || profile.candidates[0].party;
      const currentIdeology = currentData?.ideology || customCountryIdeologies[cid] || profile.candidates[0].ideology;

      const isCountryAtWar = globalWars.some(w => 
        w.status === 'ACTIVE' && 
        ((w.belligerentsA && w.belligerentsA.includes(cid)) || (w.belligerentsB && w.belligerentsB.includes(cid)))
      );

      const electionResult = runForeignCountryElection(
        cid,
        currentLeaderName,
        currentPartyName,
        currentIdeology,
        75,
        isCountryAtWar
      );

      if (electionResult && !electionResult.incumbentWon) {
        setForeignLeaders(prev => ({
          ...prev,
          [cid]: {
            leader: electionResult.winner.name,
            rulingParty: electionResult.winner.party,
            ideology: electionResult.winner.ideology,
            portrait: electionResult.winner.portrait
          }
        }));

        setCustomCountryIdeologies(prev => ({
          ...prev,
          [cid]: electionResult.winner.ideology
        }));

        setForeignElectionPopup(electionResult);
        playSound('news');

        setEventHistory(prev => [
          {
            id: `election_${cid}_${Date.now()}`,
            title: `Election in ${electionResult.countryName}: ${electionResult.winner.name} defeats ${electionResult.incumbent.name}`,
            date: getFormattedGameDate(),
            description: electionResult.summary,
            category: "GLOBAL_DIPLOMACY"
          },
          ...prev
        ]);
        break;
      }
    }
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).triggerForeignElectionForTest = (countryId = 'US', forceDefeat = true) => {
        const profile = FOREIGN_ELECTION_PROFILES[countryId] || FOREIGN_ELECTION_PROFILES.US;
        const currentData = foreignLeaders[countryId];
        const incumbentName = currentData ? currentData.leader : profile.candidates[0].name;
        const challenger = profile.candidates.find(c => c.name.toLowerCase() !== incumbentName.toLowerCase()) || profile.candidates[1];
        const incumbentCandidate = profile.candidates.find(c => c.name.toLowerCase() === incumbentName.toLowerCase()) || profile.candidates[0];

        const result: ForeignElectionResult = {
          countryId,
          countryName: profile.countryName,
          flag: profile.flag,
          incumbentWon: !forceDefeat,
          winner: forceDefeat ? challenger : incumbentCandidate,
          incumbent: incumbentCandidate,
          winnerVotesPercent: 54,
          incumbentVotesPercent: 46,
          newIdeology: forceDefeat ? challenger.ideology : incumbentCandidate.ideology,
          summary: `Election in ${profile.countryName}: ${forceDefeat ? challenger.name : incumbentCandidate.name} defeats ${incumbentName} with 54% of the vote.`
        };

        if (forceDefeat) {
          setForeignLeaders(prev => ({
            ...prev,
            [countryId]: {
              leader: challenger.name,
              rulingParty: challenger.party,
              ideology: challenger.ideology,
              portrait: challenger.portrait
            }
          }));
          setCustomCountryIdeologies(prev => ({
            ...prev,
            [countryId]: challenger.ideology
          }));
        }
        setForeignElectionPopup(result);
        playSound('news');
        return result;
      };
    }
  }, [foreignLeaders, customCountryIdeologies]);

  const handleNextMonth = () => {
    if (!selectedCountry) return;

    playSound('success');

    // 1. Advance the months count
    const nextMonths = rulingMonthsCount + 1;
    setRulingMonthsCount(nextMonths);
    
    // Check if the current term is ending
    const termLengthMonths = selectedCountry.electionCycleYears * 12;
    if (nextMonths > 0 && nextMonths % termLengthMonths === 0) {
      playSound('error'); // Dramatic sound
      
      // Snap Election / Normal Re-election
      setCurrentEvent({
        title: "END OF TERM: GENERAL ELECTIONS",
        description: `Your ${selectedCountry.electionCycleYears}-year term has concluded. The country must go to the polls. Are you ready to face the voters again?`,
        options: [
          {
            text: "Relaunch Campaign for Re-election!",
            effect: () => {
              setWarningAlert("🗳️ CAMPAIGN SEASON: Your term has ended and a new election cycle has officially begun.");
              setIsRuling(false);
              setCampaignTurn(1);
              setCurrentEvent(null);
            }
          },
          {
            text: "Step down voluntarily (Return to World Map)",
            effect: () => {
              setWarningAlert("📜 VOLUNTARY RETIREMENT: You have chosen not to seek re-election and step away from politics.");
              setActiveScreen('MAP');
              setSelectedCountry(null);
              setPlayerParty(null);
              setIsRuling(false);
              setCurrentEvent(null);
            }
          }
        ]
      });
      return; // Do not process taxes/events during term end
    }

    // Check for Civil War / Revolt Risk Rebellion
    const rebellionRoll = Math.random() * 100;
    // İsyan her ay çıkmasın: en fazla ~%35/ay (risk 100'de), iki isyan arası en az 18 ay, ilk 6 ayda yok, iç savaştayken yok
    const rebellionChance = Math.max(0, (civilWarRisk - 40) / 60) * 35;
    const canRebel = !isCivilWarMode && rulingMonthsCount >= 6 && (rulingMonthsCount - lastRebellionMonth.current) >= 18;
    if (canRebel && (civilWarRisk >= 100 || (civilWarRisk >= 40 && rebellionRoll < rebellionChance))) {
      lastRebellionMonth.current = rulingMonthsCount;
      // Trigger a dramatic Rebellion / Coup crisis!
      playSound('error');
      setCurrentEvent({
        title: "🔥 ARMED REBELLION AND UPRISING!",
        description: `CRITICAL CRISIS! Due to severe political suppression, opposition party bans, or extreme unrest, the civil war risk has surged to ${civilWarRisk}%! Armed rebel militias and resistance factions have taken up arms, barricading government ministries and marching on the Presidential Palace!`,
        options: [
          {
            text: "Deploy Armed Forces to crush the revolt! (Treasury: -$150,000, Freedom -15, Risk -45%)",
            effect: () => {
              setTreasury(prev => Math.max(0, prev - 150000));
              setFreedomIndex(prev => Math.max(10, prev - 15));
              setCivilWarRisk(prev => Math.max(0, prev - 45));
              setWarningAlert("⚔️ MILITARY CRACKDOWN: Armed forces engaged rebel cells across major cities, quelling the uprising at high cost.");
              setCurrentEvent(null);
            }
          },
          {
            text: "Enter Emergency Tactical Battle to defend the capital!",
            effect: () => {
              setCurrentEvent(null);
              const c = selectedCountry;
              if (!c) { setActiveScreen('TACTICAL_BATTLE'); return; }
              // Gerçek bir isyan savaşı kur: bölgeler hükümet ve isyancılar arasında bölünür; eski (çözülmüş) iç savaş kullanılmaz
              startRebellionCivilWar(c, parseInt(selectedScenario) || 2026).then(() => {
                setSelectedCountry(prev => prev ? { ...prev, civilWarResolved: false } : prev);
                setResolvedWarIds(prev => prev.filter(x => x !== 'CIVIL_WAR' && x !== `CIVIL_WAR_${c.id}` && x !== c.id));
                setActiveScreen('TACTICAL_BATTLE');
              });
            }
          },
          {
            text: "Decree Political Amnesty & Lift Party Bans (Freedom +25, Risk -60%)",
            effect: () => {
              setBannedParties([]);
              setFreedomIndex(prev => Math.min(100, prev + 25));
              setCivilWarRisk(prev => Math.max(0, prev - 60));
              setWarningAlert("🕊️ GENERAL AMNESTY: Opposition party bans repealed and political detainees freed. The armed rebellion has stood down.");
              setCurrentEvent(null);
            }
          },
          {
            text: "Resign and flee into exile (Resign from office, return to map)",
            effect: () => {
              setWarningAlert("✈️ EXILE: You fled the capital amidst the revolution. Your administration has collapsed.");
              setActiveScreen('MAP');
              setSelectedCountry(null);
              setPlayerParty(null);
              setIsRuling(false);
              setCurrentEvent(null);
            }
          }
        ]
      });
      return;
    }

    // Check for 1950 Korean War Trigger in ruling mode (Month 5 = June 1950)
    if (selectedScenario === '1950' && !hasTriggeredKoreanWar.current && nextMonths >= 5) {
      hasTriggeredKoreanWar.current = true;
      const kw = INITIAL_GLOBAL_WARS.find(w => w.id === 'WAR_KOREA_1950');
      if (kw) {
        setGlobalWars(prev => prev.some(w => w.id === 'WAR_KOREA_1950') ? prev : [...prev, kw]);
      }
      if (['KR', 'US', 'GB', 'TR', 'AU', 'CA'].includes(selectedCountry.id)) {
        setDiplomaticRelations(prev => ({
          ...prev,
          KP: { status: 'At War', opinion: 0 },
          CN: { status: 'At War', opinion: 0 },
          SU: { status: 'Sanctioned', opinion: 15 }
        }));
      } else if (['CN', 'KP'].includes(selectedCountry.id)) {
        setDiplomaticRelations(prev => ({
          ...prev,
          KR: { status: 'At War', opinion: 0 },
          US: { status: 'At War', opinion: 0 },
          GB: { status: 'At War', opinion: 0 },
          SU: { status: 'Alliance', opinion: 90 }
        }));
      }
      playSound('battle');
      setCurrentEvent({
        title: `🚨 25 JUNE 1950: NORTH KOREAN INVASION - THE KOREAN WAR BEGINS!`,
        description: `Historical Emergency (25 June 1950): At 04:00 KST, the Korean People's Army (KPA) crossed the 38th Parallel in massive force with T-34 armor and heavy artillery, launching an all-out invasion of the Republic of Korea! Seoul is under imminent threat, and the United Nations Security Council in New York is convening an emergency session.`,
        options: [
          {
            text: "Sponsor Immediate UN Security Council Intervention (Resolution 83)",
            effect: () => {
              setWarningAlert("⚔️ UN RESOLUTION 83: UN Member states authorize armed assistance to repel the armed invasion and restore international peace.");
              setCurrentEvent(null);
            }
          },
          {
            text: "Mobilize Military Aid & Forward Base Infrastructure (Cost: ₺120,000, Reputation +20)",
            effect: () => {
              setTreasury(prev => Math.max(0, prev - 120000));
              setInternationalReputation(prev => Math.min(100, prev + 20));
              setWarningAlert("🛡️ ARMED SUPPORT: Military aid convoys and naval patrols dispatched to the Korean peninsula.");
              setCurrentEvent(null);
            }
          },
          {
            text: "Enter Battlefield Command & Inspect War Frontline",
            effect: () => {
              setDashboardTab('TACTICAL_BATTLE');
              setCurrentEvent(null);
            }
          }
        ]
      });
    }

    // Calculate tax revenues based on tax rates
    const incomeTaxRevenue = taxRates.income * 1200;
    const corporateTaxRevenue = taxRates.corporate * 1500;
    const vatRevenue = taxRates.vat * 1000;
    const tariffRevenue = taxRates.tariffs * 400;
    
    const baseTaxYield = (incomeTaxRevenue + corporateTaxRevenue + vatRevenue + tariffRevenue);
    
    // Find finance/treasury minister
    const financeMinister = cabinet['finance'] || cabinet['treasury'];
    const financeCompetence = financeMinister ? financeMinister.competence : 0;
    const financeMultiplier = 1 + (financeCompetence * 0.003);
    
    // final tax revenue scaled by investor confidence
    const finalTaxRevenue = Math.round(baseTaxYield * (investorConfidence / 100) * financeMultiplier);
    
    // expenses: base + inflation + minister salaries
    const baseGovExpenses = 45000;
    const inflationImpact = Math.round(inflation * 4500);
    const ministerSalariesSum = Object.values(cabinet).reduce((sum: number, c) => sum + (c ? 15000 : 0), 0) as number;
    const totalExpenses = baseGovExpenses + inflationImpact + ministerSalariesSum;
    
    // Foreign aid revenues from supportive nations / allies
    const foreignAidYield: number = (Object.values(foreignAidPackages) as Array<{ status: string; amountPerTurn: number }>).reduce((sum: number, pkg) => {
      return pkg.status === 'ACCEPTED' ? sum + (pkg.amountPerTurn || 0) : sum;
    }, 0);

    const netMonthlyChange = finalTaxRevenue - totalExpenses + foreignAidYield;
    const nextTreasury = Math.max(0, treasury + netMonthlyChange);
    setTreasury(nextTreasury);

    // Fluctuating region supports dynamically so region owners shift as time goes on
    const updatedRegions = selectedCountry.regions.map(r => {
      const supports = { ...r.supports };
      const partyIds = Object.keys(supports);
      
      const changes = partyIds.map(id => {
        let change = (Math.random() * 6 - 3); // -3% to +3% random drift
        if (id === playerParty.id) {
          // Player's support drift is influenced by investor confidence & freedom index
          const baseGovRating = (investorConfidence / 10) + (freedomIndex / 10) - (inflation * 1.5);
          change += baseGovRating * 0.1;
        }
        return { id, change };
      });

      // Apply changes, bound between 1% and 100%
      changes.forEach(c => {
        supports[c.id] = Math.min(100, Math.max(1, Math.round((supports[c.id] || 0) + c.change)));
      });

      // Normalize supports to add up to 100%
      const sum = Object.values(supports).reduce((acc: number, val) => acc + (val as number), 0) as number;
      if (sum > 0) {
        partyIds.forEach(id => {
          supports[id] = Math.round(((supports[id] || 0) / sum) * 100);
        });
      }

      return { ...r, supports };
    });

    setSelectedCountry({ ...selectedCountry, regions: updatedRegions });

    // 2. Economic & confidence indicators drift
    const taxConfidenceImpact = (taxRates.corporate > 35 ? -2 : 0) + (taxRates.income > 40 ? -2 : 0);
    const inflationDelta = (inflation > 2.5 ? -0.15 : 0.05) - (financeCompetence * 0.003);
    const nextInflation = Math.max(1.0, parseFloat((inflation + inflationDelta).toFixed(2)));
    setInflation(nextInflation);

    const confidenceDelta = taxConfidenceImpact + (nextInflation > 7.5 ? -3 : 2);
    const nextConfidence = Math.max(10, Math.min(100, investorConfidence + confidenceDelta));
    setInvestorConfidence(nextConfidence);

    // 3. Ongoing Situations monthly impact & decay
    if (situations.length > 0) {
      let sitTreasury = 0;
      let sitInflation = 0;
      let sitReputation = 0;
      let sitConfidence = 0;
      let sitFreedom = 0;
      let sitApproval = 0;
      let sitCivilWar = 0;

      const updatedSituations: OngoingSituation[] = [];
      situations.forEach(sit => {
        sitTreasury += sit.monthlyEffects.treasuryDelta || 0;
        sitInflation += sit.monthlyEffects.inflationDelta || 0;
        sitReputation += sit.monthlyEffects.reputationDelta || 0;
        sitConfidence += sit.monthlyEffects.confidenceDelta || 0;
        sitFreedom += sit.monthlyEffects.freedomDelta || 0;
        sitApproval += sit.monthlyEffects.approvalDelta || 0;
        sitCivilWar += sit.monthlyEffects.civilWarRiskDelta || 0;

        const remaining = sit.remainingMonths - 1;
        if (remaining > 0) {
          updatedSituations.push({ ...sit, remainingMonths: remaining });
        } else {
          setDecisionHistory(prev => [{
            date: `Month ${nextMonths}`,
            title: sit.title,
            choice: 'Situation Concluded',
            outcomeSummary: sit.resolutionOutcome || 'Ongoing situation concluded naturally.'
          }, ...prev]);
        }
      });

      setSituations(updatedSituations);
      if (sitTreasury !== 0) setTreasury(prev => Math.max(0, prev + sitTreasury));
      if (sitInflation !== 0) setInflation(prev => Math.max(1.0, parseFloat((prev + sitInflation).toFixed(2))));
      if (sitReputation !== 0) setInternationalReputation(prev => Math.min(100, Math.max(0, prev + sitReputation)));
      if (sitConfidence !== 0) setInvestorConfidence(prev => Math.min(100, Math.max(10, prev + sitConfidence)));
      if (sitFreedom !== 0) setFreedomIndex(prev => Math.min(100, Math.max(10, prev + sitFreedom)));
      setCivilWarRisk(prev => Math.min(100, Math.max(0, prev + Math.max(-6, Math.min(2, sitCivilWar)) - (prev > 0 ? 0.5 : 0))));   // aylık artış en fazla +2, doğal sakinleşme -0.5
      if (sitApproval !== 0) adjustPublicApproval(sitApproval);
    }

    // 4. Controlled Dynamic Event Engine (Governing Phase)
    const nextTurnsSince = turnsSinceLastEvent + 1;
    setTurnsSinceLastEvent(nextTurnsSince);

    if (!activeDynamicEvent && !currentEvent && !pendingCrisis) {
      const avgPlayerSupport = (selectedCountry && playerParty) 
        ? (selectedCountry.regions.reduce((sum, r) => sum + (r.supports[playerParty.id] || 0), 0) / (selectedCountry.regions.length || 1))
        : 50;

      const calculatedStability = Math.min(100, Math.max(0, Math.round(
        (nextConfidence * 0.4) + 
        ((100 - civilWarRisk) * 0.4) + 
        (avgPlayerSupport * 0.2)
      )));

      const triggered = selectedScenario !== '2026' ? null : evaluateEventTrigger({   // olay havuzu moderndir: tarihi senaryolarda kullanılmaz
        isRuling: true,
        currentTurnOrMonth: nextMonths,
        country: selectedCountry,
        scenarioYear: selectedScenario,
        resolvedEventIds: eventHistory.map(h => h.title),
        hasPendingEvent: false,
        turnsSinceLastEvent: nextTurnsSince,
        lastEventCategory,
        stability: calculatedStability
      });

      if (triggered) {
        setActiveDynamicEvent(triggered);
        setTurnsSinceLastEvent(0);
        setLastEventCategory(triggered.category);
        playSound('battle');
      }
    }

    // 5. National election countdown check (Bypassed during active civil war)
    if (!isCivilWarMode) {
      const totalCycleMonths = selectedCountry.electionCycleYears * 12;
      if (nextMonths >= totalCycleMonths) {
        setWarningAlert(`Your ruling term is complete! It is time for the next General Elections in ${selectedCountry.name}!`);
        setIsRuling(false);
        setCampaignTurn(1);
        setRulingMonthsCount(0);
        setActiveScreen('ELECTION_SIMULATOR');
        return;
      }
    }
  };

  const handleResolveSituationEarly = (situationId: string, cost: number) => {
    if (treasury < cost) {
      playSound('error');
      setWarningAlert(`Insufficient Treasury funds! You need ${cost.toLocaleString()} ${getCurrency(selectedCountry?.id || 'US')} to enact this mitigation order.`);
      return;
    }
    playSound('success');
    setTreasury(prev => Math.max(0, prev - cost));
    const target = situations.find(s => s.id === situationId);
    setSituations(prev => prev.filter(s => s.id !== situationId));
    if (target) {
      setDecisionHistory(prev => [{
        date: `Month ${rulingMonthsCount + 1}`,
        title: target.title,
        choice: target.counterAction?.label || 'Emergency Executive Mitigation',
        outcomeSummary: target.counterAction?.effectDescription || 'Resolved early via executive decree.'
      }, ...prev]);
    }
    setWarningAlert('Executive Directive Enacted: Situation mitigated and removed from active roster.');
  };

  const handleResolveCrisis = (crisisId: string, optionIndex: number) => {
    const crisis = pendingCrisis?.id === crisisId ? pendingCrisis : STATE_CRISIS_BANK.find(c => c.id === crisisId);
    if (!crisis || !crisis.options[optionIndex]) return;

    const opt = crisis.options[optionIndex];
    playSound('click');

    // Apply immediate effects
    if (opt.immediateEffects.treasuryDelta) {
      setTreasury(prev => Math.max(0, prev + opt.immediateEffects.treasuryDelta!));
    }
    if (opt.immediateEffects.inflationDelta) {
      setInflation(prev => Math.max(1.0, parseFloat((prev + opt.immediateEffects.inflationDelta!).toFixed(2))));
    }
    if (opt.immediateEffects.reputationDelta) {
      setInternationalReputation(prev => Math.min(100, Math.max(0, prev + opt.immediateEffects.reputationDelta!)));
    }
    if (opt.immediateEffects.confidenceDelta) {
      setInvestorConfidence(prev => Math.min(100, Math.max(10, prev + opt.immediateEffects.confidenceDelta!)));
    }
    if (opt.immediateEffects.freedomDelta) {
      setFreedomIndex(prev => Math.min(100, Math.max(10, prev + opt.immediateEffects.freedomDelta!)));
    }
    if (opt.immediateEffects.civilWarRiskDelta) {
      setCivilWarRisk(prev => Math.min(100, Math.max(0, prev + opt.immediateEffects.civilWarRiskDelta!)));
    }
    if (opt.immediateEffects.approvalDelta) {
      adjustPublicApproval(opt.immediateEffects.approvalDelta);
    }

    // Spawn ongoing situation
    if (opt.spawnSituation) {
      const newSit: OngoingSituation = {
        ...opt.spawnSituation,
        id: `sit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      };
      setSituations(prev => [newSit, ...prev]);
    }

    // Add to decision history
    setDecisionHistory(prev => [{
      date: `Month ${rulingMonthsCount + 1}`,
      title: crisis.title,
      choice: opt.text,
      outcomeSummary: opt.flavorImpact
    }, ...prev]);

    setPendingCrisis(null);
    setWarningAlert(`Executive Directive Enacted: ${opt.text}`);
  };

  const handleTriggerNewCrisis = () => {
    const unhandled = STATE_CRISIS_BANK.filter(c => !decisionHistory.some(h => h.title === c.title));
    const chosen = unhandled.length > 0 
      ? unhandled[Math.floor(Math.random() * unhandled.length)]
      : STATE_CRISIS_BANK[Math.floor(Math.random() * STATE_CRISIS_BANK.length)];
    
    setPendingCrisis(chosen);
    setDashboardTab('EVENTS_SITUATIONS');
    playSound('click');
  };

  const adjustPublicApproval = (delta: number) => {
    if (!selectedCountry || !playerParty) return;
    const updatedRegions = selectedCountry.regions.map(r => {
      const supports = { ...r.supports };
      const playerSupport = supports[playerParty.id] || 0;
      const targetSupport = Math.min(100, Math.max(1, playerSupport + delta));
      const change = targetSupport - playerSupport;

      const otherParties = Object.keys(supports).filter(id => id !== playerParty.id);
      const totalOtherSupport = otherParties.reduce((sum, id) => sum + (supports[id] || 0), 0);

      if (totalOtherSupport > 0) {
        otherParties.forEach(id => {
          const share = ((supports[id] as number) || 0) / totalOtherSupport;
          supports[id] = Math.max(0.1, ((supports[id] as number) || 0) - (change * share));
        });
      }
      supports[playerParty.id] = targetSupport;

      // Normalize accurate sum to 100%
      const finalSum = (Object.values(supports) as number[]).reduce((s: number, v: number) => s + v, 0);
      if (Math.abs(finalSum - 100) > 0.1) {
        const scale = 100 / finalSum;
        Object.keys(supports).forEach(k => {
          supports[k] = (supports[k] as number) * scale;
        });
      }

      return { ...r, supports };
    });

    setSelectedCountry({ ...selectedCountry, regions: updatedRegions });
  };

  const handleWarPoliticalStance = (stance: 'SUPPORT' | 'CRITICIZE' | 'REFORM' | 'NEUTRAL') => {
    playSound('success');
    if (stance === 'SUPPORT') {
      adjustPublicApproval(4);
      setWarningAlert("🦅 PATRIOTIC STANCE: Your party declared full support for the sovereign war effort. Defense and nationalist voter groups applaud!");
    } else if (stance === 'CRITICIZE') {
      adjustPublicApproval(6);
      setWarningAlert("🕊️ ANTI-WAR POSITION: Your party condemned the government's military adventurism. Pacifist, youth, and progressive voter groups surge in support!");
    } else if (stance === 'REFORM') {
      adjustPublicApproval(3);
      setWarningAlert("🛡️ MILITARY REFORM: Your party demanded better equipment and logistics for frontline troops. Veterans and defense families approve!");
    } else {
      adjustPublicApproval(2);
      setWarningAlert("⚖️ CONSTRUCTIVE SCRUTINY: Your party urged transparent oversight and responsible defense spending.");
    }
  };

  const handleWarTurnAdvance = () => {
    playSound('click');
    if (isRuling) {
      handleNextMonth();
    } else {
      // In civil war / campaign mode, advance 1 calendar week (7 days)
      setCampaignTurn(prev => prev + 1);
    }
  };

  const handleAnnexProvinces = (annexedProvinces: string[], defeatedCountryId: string, warReparations: number) => {
    if (!selectedCountry || !playerParty) return;

    // 1. Mark persistent territorial control map
    annexedProvinces.forEach(pName => {
      setRegionController(pName, selectedCountry.id);
    });

    // 2. Update selectedCountry regions so annexed provinces become part of the country's playable territory
    const updatedRegions = [...selectedCountry.regions];
    annexedProvinces.forEach(pName => {
      const existingIdx = updatedRegions.findIndex(r => 
        r.name.toLowerCase() === pName.toLowerCase() ||
        r.name.replace(/\s+/g, '').toLowerCase() === pName.replace(/\s+/g, '').toLowerCase()
      );
      if (existingIdx >= 0) {
        const targetRegion = { ...updatedRegions[existingIdx] };
        targetRegion.supports = {
          ...targetRegion.supports,
          [playerParty.id]: 85
        };
        targetRegion.leadingParty = playerParty.name;
        targetRegion.color = playerParty.color;
        targetRegion.controlledBy = selectedCountry.id;
        targetRegion.ownerPartyId = playerParty.id;
        updatedRegions[existingIdx] = targetRegion;
      } else {
        updatedRegions.push({
          name: pName,
          population: 450000,
          supports: {
            [playerParty.id]: 80,
            ...(selectedCountry.rivals[0] ? { [selectedCountry.rivals[0].id]: 20 } : {})
          },
          leadingParty: playerParty.name,
          color: playerParty.color,
          issues: ['Sovereignty & Reconstruction', 'Economic Integration'],
          controlledBy: selectedCountry.id,
          ownerPartyId: playerParty.id
        });
      }
    });

    // 3. Add war reparations to treasury
    if (warReparations > 0) {
      setTreasury(prev => prev + warReparations);
    }

    // 4. Update country state
    handleUpdateCountry({
      ...selectedCountry,
      regions: updatedRegions
    });

    // 5. Update global wars list - remove the active war with defeated country
    if (defeatedCountryId) {
      setGlobalWars(prev => prev.filter(w => 
        !( (w.attackerCountryId === selectedCountry.id && w.defenderCountryId === defeatedCountryId) ||
           (w.defenderCountryId === selectedCountry.id && w.attackerCountryId === defeatedCountryId) )
      ));
    }

    // 6. Alert user
    setWarningAlert(`🕊️ BARIŞ ANTLAŞMASI ONAYLANDI: ${annexedProvinces.length} eyalet ${selectedCountry.name} egemenliğine dahil edildi ve $${warReparations.toLocaleString()} savaş tazminatı hazineye aktarıldı!`);
  };

  // Resolve dynamic game event choice
  const handleResolveDynamicEvent = (choice: GameEventChoice) => {
    if (!activeDynamicEvent || !selectedCountry || !playerParty) return;

    playSound('click');
    const formattedDate = getFormattedGameDate();
    const result = executeEventChoice({
      event: activeDynamicEvent,
      choice,
      country: selectedCountry,
      playerParty,
      currentDateString: formattedDate
    });

    if (result.updatedTreasuryDelta !== 0) {
      setTreasury(prev => Math.max(0, prev + result.updatedTreasuryDelta));
    }
    if (result.updatedInflationDelta !== 0) {
      setInflation(prev => Math.max(1.0, parseFloat((prev + result.updatedInflationDelta).toFixed(2))));
    }
    if (result.updatedReputationDelta !== 0) {
      setInternationalReputation(prev => Math.min(100, Math.max(0, prev + result.updatedReputationDelta)));
    }
    if (result.updatedConfidenceDelta !== 0) {
      setInvestorConfidence(prev => Math.min(100, Math.max(10, prev + result.updatedConfidenceDelta)));
    }
    if (result.updatedFreedomDelta !== 0) {
      setFreedomIndex(prev => Math.min(100, Math.max(10, prev + result.updatedFreedomDelta)));
    }
    if (result.updatedCivilWarDelta !== 0) {
      setCivilWarRisk(prev => Math.min(100, Math.max(0, prev + result.updatedCivilWarDelta)));
    }
    if (result.updatedApprovalDelta !== 0) {
      adjustPublicApproval(result.updatedApprovalDelta);
    }

    if (result.relationDeltas && Object.keys(result.relationDeltas).length > 0) {
      setDiplomaticRelations(prev => {
        const next = { ...prev };
        Object.entries(result.relationDeltas).forEach(([code, delta]) => {
          const current = next[code] || { status: 'Neutral', opinion: 50 };
          const newOp = Math.min(100, Math.max(0, current.opinion + delta));
          let newStatus = current.status;
          if (newOp >= 80) newStatus = 'Alliance';
          else if (newOp >= 65) newStatus = 'Defensive Pact';
          else if (newOp <= 20) newStatus = 'Sanctioned';
          else if (newOp <= 5) newStatus = 'At War';
          else newStatus = 'Neutral';

          next[code] = { status: newStatus, opinion: newOp };
        });
        return next;
      });
    }

    if (result.spawnedSituation) {
      setSituations(prev => [result.spawnedSituation!, ...prev]);
    }

    setEventHistory(prev => [result.logEntry, ...prev]);
    setWarningAlert(`📜 EVENT RESOLVED: ${activeDynamicEvent.title} — ${choice.text}`);
    setActiveDynamicEvent(null);
  };

  const handleUpdateCountry = (updatedCountry: Country) => {
    const syncedRegions = syncRegionOwnersAndMayors(
      updatedCountry.regions,
      updatedCountry.id,
      playerParty || undefined,
      updatedCountry.rivals
    );
    setSelectedCountry({ ...updatedCountry, regions: syncedRegions });
  };

  // Spend turn action decrementer
  const handleSpendTurn = () => {
    if (!selectedCountry || !playerParty) return;

    // Automatically award State Subsidy if seats > 0
    const totalRegions = selectedCountry.regions.length || 1;
    const avgSupport = selectedCountry.regions.reduce((acc, r) => acc + (r.supports[playerParty.id] || 0), 0) / totalRegions;
    const playerSeatsCount = Math.round((avgSupport / 100) * selectedCountry.seats);
    let subsidyPayout = 0;
    if (playerSeatsCount > 0) {
      subsidyPayout = playerSeatsCount * 1500;
    }

    // Weekly rival campaigns & player support decay across all regions
    // This maintains realistic "main difficulty" scaled to 53 weeks!
    const updatedRegions = selectedCountry.regions.map(r => {
      const supports = { ...r.supports };
      const playerSupport = supports[playerParty.id] || 0;
      
      if (playerSupport > 2) {
        // Decay is proportional to player support (higher support decays faster as rivals target you)
        // HQ level (infrastructure) mitigates decay.
        const baseDecay = 0.5 + (playerSupport / 150); // e.g. at 50% support, decay is 0.5 + 0.33 = 0.83%
        const mitigation = (r.infrastructure || 0) * 0.15; // up to 0.75% mitigation at level 5
        const actualDecay = Math.max(0, baseDecay - mitigation);
        
        const nextPlayerSupport = Math.max(2, playerSupport - actualDecay);
        const change = playerSupport - nextPlayerSupport;
        
        if (change > 0) {
          supports[playerParty.id] = nextPlayerSupport;
          
          // Distribute the decayed support back to rivals based on their baseSupport
          const rivals = Object.keys(supports).filter(id => id !== playerParty.id);
          const totalRivalBase = selectedCountry.rivals.reduce((sum, riv) => sum + riv.baseSupport, 0) || 1;
          
          rivals.forEach(rivalId => {
            const rivalDef = selectedCountry.rivals.find(riv => riv.id === rivalId);
            const share = rivalDef ? (rivalDef.baseSupport / totalRivalBase) : (1 / rivals.length);
            supports[rivalId] = (supports[rivalId] || 0) + (change * share);
          });
        }
      }
      
      // Normalize
      const sum = Object.keys(supports).reduce((s, k) => s + (supports[k] || 0), 0);
      if (Math.abs(sum - 100) > 0.1) {
        const scale = 100 / sum;
        Object.keys(supports).forEach(k => {
          supports[k] = parseFloat((supports[k] * scale).toFixed(2));
        });
      }
      
      return { ...r, supports };
    });

    const syncedRegions = syncRegionOwnersAndMayors(updatedRegions, selectedCountry.id, playerParty, selectedCountry.rivals);
    const nextCountryState = {
      ...selectedCountry,
      regions: syncedRegions
    };
    setSelectedCountry(nextCountryState);

    const next = campaignTurn + 1;
    if (next > selectedCountry.campaignTurns) {
      // Out of weeks, transition to general voting day results!
      setActiveScreen('ELECTION_SIMULATOR');
    } else {
      setCampaignTurn(next);
      if (subsidyPayout > 0) {
        setPlayerParty({
          ...playerParty,
          budget: playerParty.budget + subsidyPayout
        });
      }

      // Check for recurring dynamic domestic events during campaign phase (weighted roll, cooldown, category filter)
      const nextTurnsSince = turnsSinceLastEvent + 1;
      setTurnsSinceLastEvent(nextTurnsSince);

      if (!activeDynamicEvent && !currentEvent && !pendingCrisis) {
        const avgPlayerSupport = (selectedCountry && playerParty) 
          ? (selectedCountry.regions.reduce((sum, r) => sum + (r.supports[playerParty.id] || 0), 0) / (selectedCountry.regions.length || 1))
          : 50;

        const calculatedStability = Math.min(100, Math.max(0, Math.round(
          (investorConfidence * 0.4) + 
          ((100 - civilWarRisk) * 0.4) + 
          (avgPlayerSupport * 0.2)
        )));

        const triggered = selectedScenario !== '2026' ? null : evaluateEventTrigger({
          isRuling: false,
          currentTurnOrMonth: next,
          country: selectedCountry,
          scenarioYear: selectedScenario,
          resolvedEventIds: eventHistory.map(h => h.title),
          hasPendingEvent: false,
          turnsSinceLastEvent: nextTurnsSince,
          lastEventCategory,
          stability: calculatedStability
        });
        if (triggered) {
          setActiveDynamicEvent(triggered);
          setTurnsSinceLastEvent(0);
          setLastEventCategory(triggered.category);
          playSound('battle');
        }
      }

      // Autonomous AI Sitting Government War Conduct (Item 5)
      if (!isRuling) {
        const hasWar = Object.values(diplomaticRelations).some((r: any) => r?.status === 'At War');
        if (civilWarRisk >= 15 || hasWar) {
          if (civilWarRisk >= 15) {
            const aiRoll = Math.random();
            if (aiRoll > 0.6) {
              setCivilWarRisk(prev => Math.max(10, prev - 2));
            } else if (aiRoll < 0.25) {
              setCivilWarRisk(prev => Math.min(95, prev + 2));
            }
          }
        }
      }

      // Check for 1950 Korean War Trigger (Starts on 25 June 1950 when North Korea invades)
      const baseYear = parseInt(selectedScenario) || 2026;
      if (selectedScenario === '1950' && !hasTriggeredKoreanWar.current) {
        const turnDate = new Date(baseYear, 0, 10);
        turnDate.setDate(turnDate.getDate() + ((next - 1) * 7));
        if (turnDate >= KOREAN_WAR_TRIGGER_DATE) {
          hasTriggeredKoreanWar.current = true;
          const kw = INITIAL_GLOBAL_WARS.find(w => w.id === 'WAR_KOREA_1950');
          if (kw) {
            setGlobalWars(prev => prev.some(w => w.id === 'WAR_KOREA_1950') ? prev : [...prev, kw]);
          }
          if (selectedCountry.id === 'KP') {
            setDiplomaticRelations(prev => ({ ...prev, KR: { status: 'At War', opinion: 0 }, US: { status: 'At War', opinion: 0 } }));
          }
          if (['KR', 'US', 'GB', 'TR', 'AU', 'CA'].includes(selectedCountry.id)) {
            setDiplomaticRelations(prev => ({
              ...prev,
              KP: { status: 'At War', opinion: 0 },
              CN: { status: 'At War', opinion: 0 },
              SU: { status: 'Sanctioned', opinion: 15 }
            }));
          } else if (['CN', 'KP'].includes(selectedCountry.id)) {
            setDiplomaticRelations(prev => ({
              ...prev,
              KR: { status: 'At War', opinion: 0 },
              US: { status: 'At War', opinion: 0 },
              GB: { status: 'At War', opinion: 0 },
              SU: { status: 'Alliance', opinion: 90 }
            }));
          }
          playSound('battle');
          setCurrentEvent({
            title: `🚨 25 JUNE 1950: NORTH KOREAN INVASION - THE KOREAN WAR BEGINS!`,
            description: `Historical Emergency (25 June 1950): At 04:00 KST, the Korean People's Army (KPA) crossed the 38th Parallel in massive force with T-34 armor and heavy artillery, launching an all-out invasion of the Republic of Korea! Seoul is under imminent threat, and the United Nations Security Council in New York is convening an emergency session.`,
            options: [
              {
                text: "Sponsor Immediate UN Security Council Intervention (Resolution 83)",
                effect: () => {
                  setWarningAlert("⚔️ UN RESOLUTION 83: UN Member states authorize armed assistance to repel the armed invasion and restore international peace.");
                  setCurrentEvent(null);
                }
              },
              {
                text: "Mobilize Military Aid & Expeditionary Air Wings (Cost: ₺120,000, Reputation +20)",
                effect: () => {
                  setTreasury(prev => Math.max(0, prev - 120000));
                  setInternationalReputation(prev => Math.min(100, prev + 20));
                  setWarningAlert("🛡️ ARMED SUPPORT: Military aid convoys and naval patrols dispatched to the Korean peninsula.");
                  setCurrentEvent(null);
                }
              },
              {
                text: "Enter Battlefield Command & Inspect War Frontline",
                effect: () => {
                  setDashboardTab('TACTICAL_BATTLE');
                  setCurrentEvent(null);
                }
              }
            ]
          });
        }
      }

      // Check for 1951-1952 Colonial Independence Crisis Events
      const currentYear = baseYear + Math.floor(((next - 1) * 7) / 365);
      if (selectedScenario === '1950' && (currentYear === 1951 || currentYear === 1952) && !hasTriggeredColonialEvent.current[currentYear]) {
        hasTriggeredColonialEvent.current[currentYear] = true;
        if (selectedCountry.id === 'FR') {
          playSound('error');
          setCurrentEvent({
            title: `🔥 ${currentYear} INDOCHINA & NORTH AFRICA DECOLONIZATION CRISIS!`,
            description: `Historical Emergency (${currentYear}): Viet Minh insurgent divisions in Tonkin and nationalist independence factions in Algeria and Madagascar have launched coordinated assaults against French military garrisons! The National Assembly in Paris is in crisis.`,
            options: [
              {
                text: "Deploy Expeditionary Heavy Air Wings & Bombers (Cost: ₺160,000, Freedom -10, War Risk +20%)",
                effect: () => {
                  setTreasury(prev => Math.max(0, prev - 160000));
                  setFreedomIndex(prev => Math.max(10, prev - 10));
                  setCivilWarRisk(prev => Math.min(100, prev + 20));
                  setWarningAlert("⚔️ EXPEDITIONARY STRIKE: Air wings deployed to fortify colonial outposts and strike insurgent supply columns.");
                  setCurrentEvent(null);
                }
              },
              {
                text: "Open Diplomatic Peace Talks in Geneva for Self-Rule (Reputation +25, Freedom +15)",
                effect: () => {
                  setInternationalReputation(prev => Math.min(100, prev + 25));
                  setFreedomIndex(prev => Math.min(100, prev + 15));
                  setWarningAlert("🕊️ GENEVA ACCORDS: Autonomy protocols drafted with local representatives, stabilizing international standing.");
                  setCurrentEvent(null);
                }
              },
              {
                text: "Enter Regional Battlefield Command & Launch Munitions",
                effect: () => {
                  setDashboardTab('TACTICAL_BATTLE');
                  setCurrentEvent(null);
                }
              }
            ]
          });
        } else if (selectedCountry.id === 'GB') {
          playSound('error');
          setCurrentEvent({
            title: `🔥 ${currentYear} MAU MAU & SUEZ CANAL CRISIS!`,
            description: `Historical Emergency (${currentYear}): The Mau Mau anti-colonial rebellion in Kenya and nationalization riots in Egypt threaten British colonial garrisons across the Mediterranean and Africa!`,
            options: [
              {
                text: "Declare Imperial State of Emergency & Reinforce (Cost: ₺140,000, Freedom -12)",
                effect: () => {
                  setTreasury(prev => Math.max(0, prev - 140000));
                  setFreedomIndex(prev => Math.max(10, prev - 12));
                  setWarningAlert("🛡️ IMPERIAL GARRISON: Military reinforcements dispatched to maintain maritime corridors and regional security.");
                  setCurrentEvent(null);
                }
              },
              {
                text: "Accelerate Commonwealth Decolonization & Trade Treaties (Reputation +25, Freedom +20)",
                effect: () => {
                  setInternationalReputation(prev => Math.min(100, prev + 25));
                  setFreedomIndex(prev => Math.min(100, prev + 20));
                  setWarningAlert("🏛️ COMMONWEALTH TREATY: Diplomatic sovereignty agreements signed with regional assemblies.");
                  setCurrentEvent(null);
                }
              }
            ]
          });
        }
      }
    }
  };

  // Election simulator end callback
  const handleElectionFinished = (success: boolean, finalSeats?: Record<string, number>, newCoalition?: any) => {
    if (success && selectedCountry && playerParty) {
      if (finalSeats) {
        setElectionSeats(finalSeats);
      }
      // Add and save completed country
      if (!completedCountries.includes(selectedCountry.id)) {
        setCompletedCountries([...completedCountries, selectedCountry.id]);
      }
      
      setCountryWinCounts(prev => ({
        ...prev,
        [selectedCountry.id]: (prev[selectedCountry.id] || 0) + 1
      }));

      // Update global map ideology and freedom ratings dynamically!
      setCustomCountryIdeologies(prev => ({
        ...prev,
        [selectedCountry.id]: playerParty.ideology
      }));
      setCustomCountryFreedomScores(prev => ({
        ...prev,
        [selectedCountry.id]: freedomIndex
      }));

      // Generate dynamic AI-to-AI coalitions if no majority
      if (finalSeats) {
        const playerSeats = finalSeats[playerParty.id] || 0;
        const halfTotal = selectedCountry.seats / 2;
        if (playerSeats < halfTotal) {
          const partiesList = [
            { id: playerParty.id, name: playerParty.name, seats: finalSeats[playerParty.id] || 0, ideology: playerParty.ideology },
            ...selectedCountry.rivals.map(r => ({
              id: r.id,
              name: r.name,
              seats: finalSeats[r.id] || 0,
              ideology: r.ideology
            }))
          ];

          const generated: Coalition[] = [];

          const leftParties = partiesList.filter(p => p.id !== playerParty.id && (p.ideology.includes("Social") || p.ideology.includes("Left") || p.ideology.includes("Green") || p.ideology.includes("Marxist") || p.ideology.includes("Democratic Socialist") || p.ideology.includes("Socialist")));
          const rightParties = partiesList.filter(p => p.id !== playerParty.id && (p.ideology.includes("Conservative") || p.ideology.includes("Nationalist") || p.ideology.includes("Islamist") || p.ideology.includes("Right") || p.ideology.includes("Religious")));
          const centristParties = partiesList.filter(p => p.id !== playerParty.id && (p.ideology.includes("Centrist") || p.ideology.includes("Liberal") || p.ideology.includes("Moderate") || p.ideology.includes("Democrat")));

          if (leftParties.length >= 2) {
            const seatsSum = leftParties.reduce((sum, p) => sum + p.seats, 0);
            generated.push({
              name: "Socialist Alliance",
              parties: leftParties.map(p => p.name),
              totalSeats: seatsSum,
              ideologyAvg: "Left-Wing Progressive"
            });
          } else if (leftParties.length === 1 && centristParties.length > 0) {
            const pool = [...leftParties, centristParties[0]];
            const seatsSum = pool.reduce((sum, p) => sum + p.seats, 0);
            generated.push({
              name: "Progressive Front",
              parties: pool.map(p => p.name),
              totalSeats: seatsSum,
              ideologyAvg: "Socialist-Green Pact"
            });
          }

          if (rightParties.length >= 2) {
            const seatsSum = rightParties.reduce((sum, p) => sum + p.seats, 0);
            generated.push({
              name: "Conservative Bloc",
              parties: rightParties.map(p => p.name),
              totalSeats: seatsSum,
              ideologyAvg: "National Coalition"
            });
          }

          if (centristParties.length >= 2) {
            const seatsSum = centristParties.reduce((sum, p) => sum + p.seats, 0);
            generated.push({
              name: "Centrist Pact",
              parties: centristParties.map(p => p.name),
              totalSeats: seatsSum,
              ideologyAvg: "Grand Coalition"
            });
          }

          // Enforce strictly 1 coalition per party across generated coalitions
          const assignedParties = new Set<string>();
          const validGenerated: Coalition[] = [];

          [...generated].forEach(c => {
            const availableParties = c.parties.filter(p => !assignedParties.has(p));
            if (availableParties.length >= 2) {
              availableParties.forEach(p => assignedParties.add(p));
              validGenerated.push({
                ...c,
                parties: availableParties
              });
            }
          });

          let mergedCoals = [...(coalitions || [])];
          if (newCoalition) {
            const newPartySet = new Set(newCoalition.parties);
            mergedCoals = mergedCoals
              .map(c => ({ ...c, parties: c.parties.filter(p => !newPartySet.has(p)) }))
              .filter(c => c.parties.length >= 2);
            mergedCoals.push(newCoalition);
          } else {
            validGenerated.forEach(gen => {
              const genPartySet = new Set(gen.parties);
              mergedCoals = mergedCoals
                .map(c => ({ ...c, parties: c.parties.filter(p => !genPartySet.has(p)) }))
                .filter(c => c.parties.length >= 2);
              mergedCoals.push(gen);
            });
          }

          setCoalitions(mergedCoals);
        } else {
          if (newCoalition) {
            const newPartySet = new Set(newCoalition.parties);
            const cleaned = (coalitions || [])
              .map(c => ({ ...c, parties: c.parties.filter(p => !newPartySet.has(p)) }))
              .filter(c => c.parties.length >= 2);
            setCoalitions([...cleaned, newCoalition]);
          }
        }
      }

      const shuffled = [...ALL_PRESS_QUESTIONS].sort(() => 0.5 - Math.random());
      setActivePressQuestions(shuffled.slice(0, 3));
      setShowElectionSuccessModal(true);
      setShowPressConference(true);
      setPressConferenceIndex(0);
      setPressTreasuryBonus(0);
      setPressFreedomBonus(0);
      setPressReputationBonus(0);
      return;
    }

    setIsRuling(false);
    // Return back to operations map
    setActiveScreen('MAP');
    setSelectedCountry(null);
    setPlayerParty(null);
    setElectionSeats(null);
    setCoalitions([]);
    setCurrentEvent(null);
  };

  const handleFormCabinet = () => {
    setIsRuling(true);
    setTreasury(1000000 + pressTreasuryBonus);
    setFreedomIndex(Math.min(100, Math.max(10, 85 + pressFreedomBonus)));
    setBannedParties([]);
    setCivilWarRisk(0);
    setDashboardTab('DIPLOMACY');
    setActiveScreen('MAIN_DASHBOARD');
    setHasReshuffledPrompt(true);
    setShowElectionSuccessModal(false);
    setShowPressConference(false);
    if (pressReputationBonus !== 0) {
      setInternationalReputation(prev => Math.min(100, Math.max(0, prev + pressReputationBonus)));
    }
    // Seed initial post-election situation
    setSituations([
      {
        id: 'sit-electoral-mandate',
        title: 'Electoral Victory Mandate & Popular Goodwill',
        icon: '🎉',
        category: 'DOMESTIC',
        description: 'The national electorate has granted your administration a decisive governing mandate. Popular optimism boosts public approval and state investments.',
        sourceEvent: 'General Election Victory - Sovereign Inauguration',
        remainingMonths: 5,
        totalDuration: 5,
        monthlyEffects: {
          approvalDelta: 1.2,
          confidenceDelta: 1.0,
          treasuryDelta: 12000
        },
        resolutionOutcome: 'The initial electoral honeymoon concluded as standard parliamentary politics resumed.'
      }
    ]);
    setDecisionHistory([
      {
        date: 'Month 1',
        title: 'State Governance Inauguration',
        choice: 'Formed Executive Administration & Cabinet',
        outcomeSummary: 'Inauguration completed; executive ministries staffed and foreign diplomatic missions notified.'
      }
    ]);
  };

  const handleReturnToMap = () => {
    setIsRuling(false);
    setActiveScreen('MAP');
    setSelectedCountry(null);
    setPlayerParty(null);
    setElectionSeats(null);
    setCoalitions([]);
    setCurrentEvent(null);
    setShowElectionSuccessModal(false);
  };

  // Helper currency converter
  const getCurrency = (countryId: string) => {
    if (countryId === 'US') return '$';
    if (countryId === 'TR') return '₺';
    if (countryId === 'DE') return '€';
    if (countryId === 'GB') return '£';
    if (countryId === 'JP') return '¥';
    return '$';
  };

  const getRegimeType = (ideology: string) => {
    if (ideology === 'Sosyal Demokrat') return 'Social Democratic Republic';
    if (ideology === 'Muhafazakar') return 'National Conservative Republic';
    if (ideology === 'Nationalist') return 'Authoritarian Nationalist State';
    if (ideology === 'Liberal') return 'Federal Democratic Republic';
    if (ideology === 'Sosyalist') return 'Socialist Council Republic';
    if (ideology === 'Ekolojist') return 'Ecological Federation';
    return 'Constitutional Democracy';
  };

  const currency = selectedCountry ? getCurrency(selectedCountry.id) : '$';

  // Settle global averages for dashboard
  const getGlobalAvgSupport = () => {
    if (!selectedCountry || !playerParty) return 0;
    const total = selectedCountry.regions.reduce((acc, r) => acc + (r.supports[playerParty.id] || 0), 0);
    return Math.round(total / selectedCountry.regions.length);
  };

  const resetAllProgress = () => {
    setConfirmModal({
      title: "RESET GAME PROGRESS?",
      message: "Are you sure you want to reset all game progress? All secured countries will return to their default colors and status.",
      confirmText: "Yes, Reset Everything",
      cancelText: "No, Keep Progress",
      onConfirm: () => {
        setConfirmModal(null);
        setCompletedCountries([]);
        localStorage.removeItem('completed_world_countries');
      },
      onCancel: () => {
        setConfirmModal(null);
      }
    });
  };

  const getScenarioBg = (scenarioId: string) => {
    switch (scenarioId) {
      case '2026': return '/bg-2026.svg';
      case '1950': return '/bg-1950.svg';
      case '1936': return '/bg-1936.svg';
      case '1914': return '/bg-1914.svg';
      case '1920': return '/bg-1920.svg';
      default: return '/bg-2026.svg';
    }
  };

  return (
    <div 
      className={`min-h-screen transition-colors duration-300 font-sans ${
        darkMode 
          ? 'bg-slate-950 text-slate-100 selection:bg-indigo-500 selection:text-white' 
          : 'bg-slate-50 text-slate-900 selection:bg-indigo-300'
      }`}
      style={{
        backgroundImage: darkMode
          ? `linear-gradient(180deg, rgba(8, 12, 22, 0.50), rgba(4, 6, 12, 0.50)), url(${getScenarioBg(selectedScenario)})`
          : `linear-gradient(180deg, rgba(248, 250, 252, 0.50), rgba(241, 245, 249, 0.50)), url(${getScenarioBg(selectedScenario)})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
      }}
    >
      
      <style>{`
        @keyframes marquee {
          0% { transform: translate3d(50%, 0, 0); }
          100% { transform: translate3d(-100%, 0, 0); }
        }
        .animate-marquee {
          animation: marquee 35s linear infinite;
        }
      `}</style>

      {/* Dynamic English Breaking News Ticker */}
      <div className="bg-red-700 text-white text-[10px] sm:text-[11px] font-bold h-7 flex items-center overflow-hidden border-b border-red-800 font-mono relative select-none">
        <div className="bg-red-900 px-3 h-full flex items-center gap-1.5 shrink-0 z-10 border-r border-red-800">
          <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping"></span>
          <span>BREAKING NEWS</span>
        </div>
        <div className="w-full relative overflow-hidden flex items-center h-full">
          <div className="whitespace-nowrap flex gap-16 absolute animate-marquee">
            {newsTickerItems.map((item, index) => (
              <span key={index} className={item.includes("🏛️") || item.includes("📜") ? "text-amber-300" : ""}>
                {item}
              </span>
            ))}
          </div>
        </div>
      </div>
      
      {/* Top Universal Navbar */}
      <nav className={`border-b sticky top-0 z-50 transition-all ${
        darkMode ? 'bg-slate-950/80 border-slate-900 backdrop-blur-md' : 'bg-white/80 border-slate-200 backdrop-blur-md shadow-sm'
      }`}>
        <div className="max-w-7xl mx-auto px-4 lg:px-6 h-16 flex items-center justify-between gap-4">
          <div 
            onClick={() => {
              playSound('click');
              setActiveScreen('START_SCREEN');
              setSelectedCountry(null);
              setPlayerParty(null);
            }}
            className="flex items-center gap-2.5 cursor-pointer hover:opacity-85 transition-all"
            id="nav-logo"
            title="Return to Main Menu"
          >
            <span className="text-3xl select-none animate-pulse">🗺️</span>
            <div>
              <span className="text-[10px] tracking-widest font-mono text-indigo-500 font-bold block leading-none">GLOBAL EDITION</span>
              <h1 className="text-lg font-black tracking-tight mt-0.5 font-mono">BURDEN OF SOVEREIGNTY</h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {activeScreen !== 'START_SCREEN' && (
              <button
                onClick={() => {
                  playSound('click');
                  setActiveScreen('START_SCREEN');
                  setSelectedCountry(null);
                  setPlayerParty(null);
                }}
                className={`p-2 px-3 rounded-xl transition-all duration-300 flex items-center justify-center border text-xs font-bold gap-1.5 ${
                  darkMode
                    ? 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 shadow-sm'
                }`}
                title="Return to Main Menu"
              >
                <Home className="w-4 h-4 text-indigo-400" /> <span className="hidden sm:inline">{u('mainMenu')}</span>
              </button>
            )}

            {/* Scenario & Difficulty Badges */}
            {activeScreen !== 'START_SCREEN' && (
              <div className="flex items-center gap-1.5">
                <div
                  className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-mono font-bold tracking-wider uppercase flex items-center gap-1.5 ${
                    darkMode
                      ? 'bg-slate-900/90 border-[#c9a26a]/40 text-[#dab97c]'
                      : 'bg-amber-50 border-amber-300 text-amber-900'
                  }`}
                  title={`Active Scenario Era: ${selectedScenario}`}
                >
                  <span className="opacity-60 text-[9px]">ERA</span>
                  <span>{selectedScenario}</span>
                </div>

                <div
                  className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-mono font-bold tracking-wider uppercase flex items-center gap-1.5 ${
                    gameDifficulty === 'EASY'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                      : gameDifficulty === 'HARD'
                      ? 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                      : darkMode
                      ? 'bg-[#c9a26a]/10 border-[#c9a26a]/30 text-[#dab97c]'
                      : 'bg-amber-50 border-amber-300 text-amber-800'
                  }`}
                  title={`Selected Difficulty: ${gameDifficulty}`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
                  {gameDifficulty}
                </div>
              </div>
            )}

            {/* Play Guide */}
            <button
              id="how-to-play-toggle"
              onClick={() => { playSound('click'); setShowHowToPlay(true); }}
              className={`p-2 rounded-xl transition-all duration-300 flex items-center justify-center border text-xs font-bold gap-1.5 ${
                darkMode
                  ? 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 shadow-sm'
              }`}
            >
              <Info className="w-4 h-4 text-indigo-400" /> <span className="hidden sm:inline">{u('howToPlay')}</span>
            </button>

            {/* Clear database progress */}
            <button
              id="reset-prog-btn"
              onClick={() => { playSound('click'); resetAllProgress(); }}
              className={`p-2 rounded-xl transition-all border text-xs font-semibold hover:border-rose-500/20 hover:bg-rose-500/5 hover:text-rose-450 ${
                darkMode ? 'bg-slate-900 border-slate-800 text-slate-400' : 'bg-white border-slate-200 text-slate-500'
              }`}
              title="Reset Progress"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            {/* Sound Toggle */}
            <button
              id="sound-toggle-btn"
              onClick={handleToggleMute}
              className={`p-2 rounded-xl transition-all border text-xs font-semibold hover:border-indigo-500/20 hover:bg-indigo-500/5 ${
                darkMode
                  ? 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-300'
                  : 'bg-white border-slate-200 text-slate-500 hover:text-slate-700'
              }`}
              title={muted ? "Unmute Sounds" : "Mute Sounds"}
            >
              {muted ? <VolumeX className="w-4 h-4 text-rose-500" /> : <Volume2 className="w-4 h-4 text-emerald-500" />}
            </button>

            <ThemeToggle darkMode={darkMode} onToggle={() => setDarkMode(!darkMode)} />
          </div>
        </div>
      </nav>

      {/* Main Container screen routers */}
      <main className="py-2">
        {activeScreen === 'START_SCREEN' && (
          <StartScreen
            darkMode={darkMode}
            onPlay={(difficulty, scenario) => {
              setGameDifficulty(difficulty);
              setSelectedScenario(scenario);
              playSound('click');
              setActiveScreen('MAP');
            }}
            onSettings={() => { 
              playSound('click'); 
              setSettingsTab('settings');
              setIsSettingsOpen(true);
            }}
            onLanguages={() => { 
              playSound('click'); 
              setSettingsTab('languages');
              setIsSettingsOpen(true);
            }}
          />
        )}

        {activeScreen === 'MAP' && (
          <WorldMap
            completedCountries={completedCountries}
            countryWinCounts={countryWinCounts}
            onSelectCountry={handleSelectCountry}
            darkMode={darkMode}
            scenario={selectedScenario}
            countryIdeologies={customCountryIdeologies}
            countryFreedomScores={customCountryFreedomScores}
            activeWarIds={globalWars.map(w => w.id)}
          />
        )}

        {activeScreen === 'PARTY_CREATOR' && selectedCountry && (
          <PartyCreator
            country={selectedCountry}
            onBack={() => setActiveScreen('MAP')}
            onCreateParty={handleCreateParty}
            darkMode={darkMode}
            difficulty={gameDifficulty}
          />
        )}

        {activeScreen === 'FACTION_SELECT' && selectedCountry && (
          <FactionSelectView
            country={selectedCountry}
            darkMode={darkMode}
            onBack={() => setActiveScreen('MAP')}
            onSelectFaction={handleSelectCivilWarFaction}
          />
        )}

        {/* OPERATIONS HUD GENERAL DASHBOARD */}
        {activeScreen === 'MAIN_DASHBOARD' && selectedCountry && playerParty && (() => {
          const currentCountryMode = getCountryMode(selectedCountry);
          const isCivilWarMode = currentCountryMode === 'civilwar';
          const isHybridMode = currentCountryMode === 'hybrid';
          const totalCountryRegions = selectedCountry.regions?.length || 1;
          const playerHeldRegions = selectedCountry.regions?.filter(r => 
            r.controlledBy === playerParty.id || r.ownerPartyId === playerParty.id
          ).length || 0;
          const playerTerritoryPercent = Math.max(
            civilWarPlayerPercent,
            Math.round((playerHeldRegions / totalCountryRegions) * 100)
          );

          const canRestoreElections = isCivilWarMode && (playerTerritoryPercent >= 90);

          const permissions: AuthorityPermissions = getAuthorityPermissions({
            isRuling,
            countryMode: currentCountryMode,
            isJuniorMember,
            playerPartyId: playerParty.id,
            countryId: selectedCountry.id
          });

          const activeDashboardTab = isCivilWarMode && (dashboardTab === 'CAMPAIGN' || !dashboardTab) ? 'TACTICAL_BATTLE' : dashboardTab;

          return (
            <div className="w-full max-w-7xl mx-auto p-4 lg:p-6 flex flex-col gap-6">
            
            {/* COUNTRY DASHBOARD COCKPIT HEADER ACTIONS */}
            <div 
              className={`p-6 rounded-3xl border transition-all relative overflow-hidden ${
                darkMode ? 'border-slate-800/80 shadow-2xl' : 'border-slate-200 shadow-sm'
              }`}
              style={{
                backgroundImage: darkMode
                  ? `linear-gradient(135deg, rgba(15, 23, 42, 0.50), rgba(2, 6, 23, 0.50)), url(${getScenarioBg(selectedScenario)})`
                  : `linear-gradient(135deg, rgba(255, 255, 255, 0.50), rgba(248, 250, 252, 0.50)), url(${getScenarioBg(selectedScenario)})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }}
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                
                {/* 1. Brand info */}
                <div className="flex items-center gap-4.5">
                  <div className="relative shrink-0 select-none">
                    <span className="text-3xl absolute -bottom-1 -right-1 filter drop-shadow z-10">{selectedCountry?.flag || '🌐'}</span>
                    <div 
                      className="w-16 h-16 rounded-full overflow-hidden border-2 shadow-md relative bg-slate-800"
                      style={{ borderColor: playerParty.color }}
                    >
                      {playerParty.photo ? (
                        <img 
                          src={playerParty.photo} 
                          alt={playerParty.leader} 
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover" 
                        />
                      ) : (
                        <div 
                          style={{ background: playerParty.color }} 
                          className="w-full h-full flex items-center justify-center text-white font-bold text-lg uppercase"
                        >
                          {playerParty.name.split(' ').map(w => w[0]).join('').slice(0,3).toUpperCase()}
                        </div>
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h2 className="text-lg font-bold tracking-tight">
                        {isCivilWarMode
                          ? `${selectedCountry.name} War Theater Command`
                          : isRuling 
                            ? `${selectedCountry.name} Government Executive Office` 
                            : `${selectedCountry.name} Campaign HQ`}
                      </h2>
                      <span 
                        className="text-[10px] px-2.5 py-0.5 rounded-full font-black uppercase tracking-wide flex items-center gap-1 text-white shadow-sm"
                        style={{ backgroundColor: playerParty.color }}
                      >
                        {isCivilWarMode ? `BELLIGERENT FACTION: ${playerParty.name}` : isRuling ? 'RULING GOVERNMENT' : playerParty.name}
                      </span>
                      <span 
                        className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold uppercase tracking-wide border shadow-xs ${
                          permissions.authorityRole === 'RULING_EXECUTIVE'
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                            : permissions.authorityRole === 'FACTION_COMMANDER'
                              ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                              : permissions.authorityRole === 'OPPOSITION_CANDIDATE'
                                ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                                : 'bg-slate-500/20 text-slate-300 border-slate-500/40'
                        }`}
                        title={permissions.authorityDescription}
                      >
                        Authority: {permissions.authorityTitle}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 mt-1">
                      <div>
                        {isCivilWarMode
                          ? 'Faction Commander: '
                          : selectedCountry.id === 'US' ? (isRuling ? 'President:' : 'Presidential Candidate:') : selectedCountry.id === 'TR' ? (isRuling ? 'President:' : 'Presidential Candidate:') : selectedCountry.id === 'DE' ? (isRuling ? 'Chancellor:' : 'Chancellor Candidate:') : (isRuling ? 'Head of State:' : 'Leader:')} <strong className={darkMode ? 'text-slate-200' : 'text-slate-800'}>{playerParty.leader}</strong>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 flex-wrap">
                        <span>{isCivilWarMode ? 'War State:' : 'Ideology:'} <strong className={darkMode ? 'text-slate-250' : 'text-slate-750'}>{isCivilWarMode ? 'Sovereign Territorial Conflict' : playerParty.ideology}</strong></span>
                        {isRuling && !isCivilWarMode && (
                          <span className="text-indigo-400 font-bold bg-indigo-500/10 px-2 py-0.5 rounded text-[10px] uppercase font-mono">
                            Regime: {getRegimeType(playerParty.ideology)}
                          </span>
                        )}
                        {activeForeignAidTotal > 0 && (
                          <span className="text-emerald-400 font-bold bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 rounded text-[10px] uppercase font-mono flex items-center gap-1" title="Active recurring foreign aid">
                            <ShieldCheck className="w-3 h-3 text-emerald-400 shrink-0" />
                            Foreign Aid: +${activeForeignAidTotal.toLocaleString()}/mo
                          </span>
                        )}
                        {isCivilWarMode && (
                          <span className="text-red-400 font-bold bg-red-500/10 px-2 py-0.5 rounded text-[10px] uppercase font-mono">
                            Status: Armed Belligerent
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Core attributes HUD dials */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-black/20 p-4 rounded-2xl border border-slate-500/5 min-w-0 flex-grow max-w-3xl">
                  {/* Countdown action / Year Tracker */}
                  <div className="flex items-center gap-2.5">
                    <Calendar className="w-5 h-5 text-indigo-400 shrink-0 animate-pulse" />
                    <div>
                      <span className="text-[9px] text-slate-400 font-mono font-bold uppercase">
                        {isCivilWarMode ? 'TERRITORY HELD' : isRuling ? 'NEXT ELECTION' : (selectedCountry.id === 'US' ? 'PRESIDENTIAL CAMPAIGN' : selectedCountry.id === 'TR' ? 'GENERAL ELECTION' : selectedCountry.id === 'DE' ? 'GENERAL ELECTION' : 'CAMPAIGN WEEK')}
                      </span>
                      <div className="text-xs font-black font-mono text-indigo-400">
                        {isCivilWarMode ? `${playerHeldRegions}/${totalCountryRegions} (${playerTerritoryPercent}%)` : isRuling ? getNextElectionCountdown() : `${campaignTurn} / ${selectedCountry.campaignTurns} Wk`}
                      </div>
                    </div>
                  </div>

                  {/* State Treasury vs Party Budget */}
                  <div className="flex items-center gap-2.5">
                    <Coins className="w-5 h-5 text-amber-400 shrink-0" />
                    <div>
                      <span className="text-[9px] text-slate-400 font-mono font-semibold uppercase flex items-center justify-between">
                        <span>{isCivilWarMode ? 'FACTION WAR CHEST' : isRuling ? 'STATE TREASURY' : 'PARTY BUDGET'}</span>
                      </span>
                      <div className="text-sm font-black font-mono text-emerald-400">
                        {currency}{isRuling ? (treasury ?? 0).toLocaleString() : (playerParty?.budget ?? 0).toLocaleString()}
                      </div>
                      {activeForeignAidTotal > 0 && (
                        <div className="text-[9px] font-mono font-bold text-emerald-300/90 flex items-center gap-0.5 mt-0.5" title="Recurring per-turn foreign aid received">
                          <ShieldCheck className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                          <span>+${activeForeignAidTotal.toLocaleString()}/mo aid</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Reputation / Influence */}
                  <div className="flex items-center gap-2.5">
                    <Award className="w-5 h-5 text-cyan-400 shrink-0" />
                    <div>
                      <span className="text-[9px] text-slate-400 font-mono font-semibold uppercase">
                        {isCivilWarMode ? 'WAR INFLUENCE' : isRuling ? 'INTL REPUTATION' : 'POLITICAL INFLUENCE'}
                      </span>
                      <div className="text-sm font-black font-mono text-cyan-400">
                        {isRuling ? `${internationalReputation}/100` : `${playerParty.influence} Influence`}
                      </div>
                    </div>
                  </div>

                  {/* Freedom Index / Vote Share */}
                  <div className="flex items-center gap-2.5">
                    <Users className="w-5 h-5 text-rose-400 shrink-0" />
                    <div>
                      <span className="text-[9px] text-slate-400 font-mono font-semibold uppercase">
                        {isCivilWarMode ? 'TERRITORY CONTROL' : isRuling ? 'FREEDOM INDEX' : 'EST. VOTE SHARE'}
                      </span>
                      <div className="text-sm font-black font-mono text-rose-500">
                        {isCivilWarMode ? `% ${playerTerritoryPercent}` : isRuling ? `${freedomIndex}/100` : `% ${getGlobalAvgSupport()}`}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. Top-Right Date & Selected Time Advancement Controls */}
                <div className="flex flex-col gap-2 shrink-0 min-w-[240px] items-end">
                  {/* Current Date Display */}
                  <div className={`w-full px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs font-mono font-bold ${
                    darkMode ? 'bg-slate-950/80 border-slate-800 text-indigo-400' : 'bg-slate-50 border-slate-200 text-indigo-600'
                  }`}>
                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-indigo-400 animate-pulse" />
                      <span>{getFormattedGameDate()}</span>
                    </div>
                    <span className="text-[10px] text-slate-500 font-normal px-2 py-0.5 rounded bg-slate-800/40">
                      {isRuling ? `${u('month')} ${rulingMonthsCount + 1}` : `${u('week')} ${campaignTurn} / ${selectedCountry.campaignTurns}`}
                    </span>
                  </div>

                  {/* Active Time Mode Badge & Controls Container */}
                  <div className={`w-full p-2 rounded-xl border flex flex-col gap-1.5 ${
                    darkMode ? 'bg-slate-950/90 border-slate-800' : 'bg-slate-50 border-slate-200 shadow-xs'
                  }`}>
                    <div className="flex items-center justify-between">
                      <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-slate-400">
                        ⏱️ {u('realTimeFlow')}
                      </span>
                    </div>

                    {/* Controls Row */}
                    {timeAdvanceMode === 'FLOW' ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          id="auto-time-flow-btn"
                          onClick={() => {
                            setIsAutoPlayingTime(!isAutoPlayingTime);
                            playSound('click');
                          }}
                          className={`flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                            isAutoPlayingTime
                              ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 shadow-md animate-pulse'
                              : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                          }`}
                        >
                          {isAutoPlayingTime ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                          {isAutoPlayingTime ? u('pauseTime') : u('startTime')}
                        </button>

                        {/* Speed Selector */}
                        <div className={`p-0.5 rounded-lg border flex gap-0.5 ${
                          darkMode ? 'bg-slate-900 border-slate-800' : 'bg-slate-200 border-slate-300'
                        }`}>
                          {([['1x', 3], ['2x', 4], ['5x', 5]] as const).map(([spdLabel, spd]) => (
                            <button
                              key={spdLabel}
                              onClick={() => { setTimeSpeed(spd); playSound('click'); }}
                              className={`px-1.5 py-0.5 text-[9px] font-mono font-black rounded cursor-pointer transition-all ${
                                timeSpeed === spd
                                  ? 'bg-indigo-600 text-white'
                                  : 'text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              {spdLabel}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div>
                        {isCivilWarMode ? (
                          <button
                            id="next-war-month-btn"
                            onClick={handleNextMonth}
                            className="w-full py-1.5 px-3 rounded-lg text-xs font-black bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center gap-1.5 transition-all outline-none cursor-pointer shadow-md shadow-rose-500/10 border border-rose-500/50"
                          >
                            <ShieldAlert className="w-3.5 h-3.5" /> Advance War Month
                          </button>
                        ) : isRuling ? (
                          <button
                            id="next-month-btn"
                            onClick={handleNextMonth}
                            className="w-full py-1.5 px-3 rounded-lg text-xs font-black bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center gap-1.5 transition-all outline-none cursor-pointer shadow-md shadow-emerald-500/10 border border-emerald-500/50"
                          >
                            <Calendar className="w-3.5 h-3.5" /> Next Month
                          </button>
                        ) : (
                          <button
                            id="spend-turn-btn"
                            onClick={handleSpendTurn}
                            className="w-full py-1.5 px-3 rounded-lg text-xs font-black bg-indigo-600 hover:bg-indigo-500 text-white flex items-center justify-center gap-1.5 transition-all outline-none cursor-pointer shadow-md shadow-indigo-500/10 border border-indigo-500/50"
                          >
                            <FastForward className="w-3.5 h-3.5" /> Advance Week ({campaignTurn}/{selectedCountry.campaignTurns})
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {!isRuling && !isCivilWarMode && hasNoFreeElections(selectedCountry) && (
                    <button
                      onClick={() => { playSound('click'); setActiveScreen('ELECTION_SIMULATOR'); }}
                      title={u('uprisingHint')}
                      className="w-full py-1.5 px-3 rounded-lg text-xs font-black bg-rose-700 hover:bg-rose-600 text-white flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                    >
                      <Swords className="w-3.5 h-3.5" /> {u('launchUprising')}
                    </button>
                  )}
                  {selectedScenario === '2026' && <NeighborGovPanel events={neighborEvents} darkMode={darkMode} />}

                  <button
                    onClick={() => {
                      const msg = isRuling 
                        ? 'Return to the World Map? Your cabinet, diplomacy, and taxation settings are preserved.'
                        : 'Are you sure you want to abort the current campaign and return to the World Map? All current progress for this country will be lost.';
                      
                      setConfirmModal({
                        title: isRuling ? "EXIT TO WORLD MAP?" : "ABORT ACTIVE CAMPAIGN?",
                        message: msg,
                        confirmText: isRuling ? "Yes, Exit" : "Yes, Abort",
                        cancelText: "No, Continue",
                        onConfirm: () => {
                          setConfirmModal(null);
                          setActiveScreen('MAP');
                          setSelectedCountry(null);
                          setPlayerParty(null);
                        },
                        onCancel: () => {
                          setConfirmModal(null);
                        }
                      });
                    }}
                    className={`w-full py-1 px-3 rounded-lg text-[10px] font-semibold border flex items-center justify-center gap-1.5 transition-all outline-none cursor-pointer ${
                      darkMode ? 'bg-slate-900/60 hover:bg-slate-800 text-slate-400 border-slate-800' : 'bg-slate-100 hover:bg-slate-200 text-slate-600 border-slate-200'
                    }`}
                  >
                    <LogOut className="w-3 h-3" /> {isRuling ? 'Exit to Map' : 'Abort Campaign'}
                  </button>
                </div>
              </div>

              {/* Character stats indicators row */}
              <div className="flex items-center gap-4 flex-wrap mt-4 pt-3 border-t border-slate-500/10 text-[10px] font-mono text-slate-400">
                <span className="font-bold uppercase tracking-wider">Leader Stats:</span>
                <span className="flex items-center gap-1 bg-slate-500/5 px-2 py-0.5 rounded border border-slate-500/5">
                  <span className="text-rose-400">♥</span> Charisma: {playerParty.traits.charisma}
                </span>
                <span className="flex items-center gap-1 bg-slate-500/5 px-2 py-0.5 rounded border border-slate-500/5">
                  <span className="text-amber-400">📢</span> Eloquence: {playerParty.traits.eloquence}
                </span>
                <span className="flex items-center gap-1 bg-slate-500/5 px-2 py-0.5 rounded border border-slate-500/5">
                  <span className="text-emerald-400">👥</span> Organization: {playerParty.traits.organization}
                </span>
                <span className="flex items-center gap-1 bg-slate-500/5 px-2 py-0.5 rounded border border-slate-500/5">
                  <span className="text-cyan-400">♟</span> Strategy: {playerParty.traits.strategy}
                </span>
                {isRuling && (
                  <>
                    <span className="flex items-center gap-1 bg-slate-500/5 px-2 py-0.5 rounded border border-slate-500/5 text-amber-500 font-bold">
                      ⚠️ Revolt Risk: {civilWarRisk}%
                    </span>
                    <span className="flex items-center gap-1 bg-slate-500/5 px-2 py-0.5 rounded border border-slate-500/5 text-cyan-400">
                      📈 Investor Confidence: {investorConfidence}%
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* FORM CABINET PROMPT BANNER */}
            {hasReshuffledPrompt && (
              <div className="p-5 rounded-3xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-xs flex justify-between items-center animate-fade-in shadow-md">
                <div className="flex items-center gap-3">
                  <span className="text-2xl">🏛️</span>
                  <div>
                    <strong className="block text-slate-100 text-sm">Executive Cabinet Formation</strong>
                    <span className="text-slate-400 mt-1 block">"Do you want to form a cabinet / reshuffle ministers?" Your political transition is active.</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => { setHasReshuffledPrompt(false); setDashboardTab('CABINET'); playSound('click'); }}
                    className="px-4 py-2 bg-indigo-650 hover:bg-indigo-600 text-white font-bold text-[10px] uppercase tracking-wider rounded-xl cursor-pointer"
                  >
                    Form Cabinet Now
                  </button>
                  <button
                    onClick={() => setHasReshuffledPrompt(false)}
                    className="p-1.5 hover:bg-slate-500/10 rounded-lg cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* CIVIL WAR RESTORE NATIONAL CONTROL / STATUS BANNER */}
            {isCivilWarMode && (
              <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 transition-all shadow-md ${
                canRestoreElections
                  ? 'bg-gradient-to-r from-emerald-600/30 via-teal-600/20 to-indigo-600/30 border-emerald-500/50 text-emerald-200 shadow-emerald-500/10 animate-pulse'
                  : darkMode 
                    ? 'bg-amber-950/25 border-amber-500/40 text-amber-200' 
                    : 'bg-amber-50 border-amber-300 text-amber-900'
              }`}>
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold shrink-0 text-xl ${
                    canRestoreElections 
                      ? 'bg-emerald-500/20 text-emerald-400' 
                      : 'bg-amber-500/20 text-amber-400'
                  }`}>
                    {canRestoreElections ? '🕊️' : '⚔️'}
                  </div>
                  <div>
                    <h3 className={`text-sm font-black uppercase tracking-wider ${
                      canRestoreElections ? 'text-emerald-300' : 'text-amber-300'
                    }`}>
                      {canRestoreElections 
                        ? `Constitutional Victory Condition Achieved (${playerTerritoryPercent}% Hegemony)!`
                        : 'Civil war in progress — restore national control to unlock civilian government.'}
                    </h3>
                    <p className="text-xs text-slate-300 mt-0.5 max-w-3xl leading-relaxed">
                      {canRestoreElections
                        ? `You have secured ${playerTerritoryPercent}% of national territory (Requirement: 90% Superiority achieved)! You can now reconstitute sovereign civilian order and unlock democratic constitutional elections.`
                        : `Martial law active. Parliaments, civilian ministries, and electoral campaigns are frozen. Direct faction command is restricted to War Frontline, Wartime Finance, and World Diplomacy until national control is secured (${playerHeldRegions}/${totalCountryRegions} regions held, ${playerTerritoryPercent}% / 90% needed).`}
                    </p>
                  </div>
                </div>

                {canRestoreElections ? (
                  <button
                    id="btn-restore-elections"
                    onClick={handleTransitionCivilWarToElectoral}
                    className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider shadow-lg transition-all cursor-pointer flex items-center gap-1.5 shrink-0"
                  >
                    <Sparkles className="w-4 h-4 text-slate-950" />
                    Restore Civilian Government
                  </button>
                ) : (
                  <div className="text-[11px] font-mono font-bold px-3 py-1.5 rounded-xl bg-black/40 border border-amber-500/30 text-amber-300 shrink-0">
                    Control: {playerTerritoryPercent}% / 90% Target
                  </div>
                )}
              </div>
            )}

            {/* UNIFIED SYSTEM NAVIGATION BAR (Strict Ordering & Phase Lock State) */}
            <div className="flex flex-col gap-2.5">
              <div className={`p-2 rounded-2xl border flex items-center justify-between gap-2 flex-wrap ${
                darkMode ? 'bg-slate-900/90 border-slate-800 shadow-md' : 'bg-white border-slate-200 shadow-sm'
              }`}>
                <div className="flex items-center gap-1.5 flex-wrap flex-1 overflow-x-auto py-0.5">
                  {isCivilWarMode ? (
                    <>
                      {/* 1. WAR FRONTLINE (Primary Active Theater) */}
                      <button
                        id="tab-war-frontline"
                        onClick={() => {
                          playSound('click');
                          setDashboardTab('TACTICAL_BATTLE');
                        }}
                        title="Frontline military sectors, theaters, and tactical combat"
                        className={`px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                          activeDashboardTab === 'TACTICAL_BATTLE'
                            ? 'bg-rose-600 text-white shadow-sm font-black'
                            : darkMode ? 'text-slate-300 hover:bg-slate-800/60' : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <Swords className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        <span>{u('tabWarFrontline')}</span>
                      </button>

                      {/* 2. WARTIME FINANCE */}
                      <button
                        id="tab-treasury-finance"
                        onClick={() => {
                          playSound('click');
                          setDashboardTab('FINANCE');
                        }}
                        title="Wartime finance, military spending, manpower, supplies, and external aid"
                        className={`px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                          activeDashboardTab === 'FINANCE'
                            ? 'bg-amber-600 text-white shadow-sm font-black'
                            : darkMode ? 'text-slate-300 hover:bg-slate-800/60' : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <Coins className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span>{u('tabFinance')}</span>
                      </button>

                      {/* 3. WORLD DIPLOMACY */}
                      <button
                        id="tab-world-diplomacy"
                        onClick={() => {
                          playSound('click');
                          setDashboardTab('DIPLOMACY');
                        }}
                        title="Global diplomacy, military alliances, foreign aid, and international relations"
                        className={`px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                          activeDashboardTab === 'DIPLOMACY' || activeDashboardTab === 'TACTICAL_MAP'
                            ? 'bg-cyan-600 text-white shadow-sm font-black'
                            : darkMode ? 'text-slate-300 hover:bg-slate-800/60' : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <Globe className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                        <span>World Diplomacy</span>
                      </button>
                    </>
                  ) : (
                    <>
                      {/* 1. PROVINCES & CAMPAIGN */}
                      <button
                        id="tab-provinces-campaign"
                        onClick={() => {
                          if (isJuniorMember) {
                            playSound('error');
                            setWarningAlert("🔒 You must win the party congress first before launching national campaign rallies!");
                            return;
                          }
                          playSound('click');
                          setDashboardTab('CAMPAIGN');
                        }}
                        disabled={isJuniorMember}
                        title={isJuniorMember ? "Available after winning party leadership" : "Provinces and electoral campaign"}
                        className={`px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all whitespace-nowrap ${
                          isJuniorMember 
                            ? 'opacity-40 text-slate-500 cursor-not-allowed bg-slate-900/20' 
                            : dashboardTab === 'CAMPAIGN'
                              ? 'bg-indigo-600 text-white shadow-sm cursor-pointer'
                              : darkMode ? 'text-slate-300 hover:bg-slate-800/60 cursor-pointer' : 'text-slate-700 hover:bg-slate-100 cursor-pointer'
                        }`}
                      >
                        <Megaphone className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                        <span>Provinces & Campaign</span>
                        {isJuniorMember && <Lock className="w-3 h-3 text-slate-500 shrink-0" />}
                      </button>

                      {/* 2. PARTY CONGRESS */}
                      <button
                        id="tab-party-congress"
                        onClick={() => {
                          playSound('click');
                          setDashboardTab('CONGRESS');
                        }}
                        title="Party leadership convention, delegates, and faction loyalty"
                        className={`px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all whitespace-nowrap ${
                          dashboardTab === 'CONGRESS'
                            ? 'bg-indigo-600 text-white shadow-sm cursor-pointer'
                            : darkMode ? 'text-slate-300 hover:bg-slate-800/60 cursor-pointer' : 'text-slate-700 hover:bg-slate-100 cursor-pointer'
                        }`}
                      >
                        <Users className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                        <span>Party Congress</span>
                      </button>

                      {/* 3. EVENTS & SITUATIONS */}
                      <button
                        id="tab-events-situations"
                        onClick={() => {
                          playSound('click');
                          setDashboardTab('EVENTS_SITUATIONS');
                        }}
                        title="Active crises, ongoing national situations, and state decrees"
                        className={`px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                          dashboardTab === 'EVENTS_SITUATIONS'
                            ? 'bg-amber-500 text-slate-950 shadow-sm font-black'
                            : darkMode ? 'text-slate-300 hover:bg-slate-800/60' : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <Zap className={`w-3.5 h-3.5 shrink-0 ${dashboardTab === 'EVENTS_SITUATIONS' ? 'text-slate-950' : 'text-amber-400'}`} />
                        <span>Events & Situations</span>
                        {situations.length > 0 && (
                          <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-mono font-bold ${
                            dashboardTab === 'EVENTS_SITUATIONS' ? 'bg-slate-900 text-amber-300' : 'bg-amber-500/20 text-amber-300'
                          }`}>
                            {situations.length}
                          </span>
                        )}
                      </button>

                      {/* 4. PARLIAMENT & BILLS */}
                      <button
                        id="tab-parliament-bills"
                        onClick={() => {
                          if (isJuniorMember) {
                            playSound('error');
                            setWarningAlert("🔒 Available after winning party leadership");
                            return;
                          }
                          playSound('click');
                          setDashboardTab('PARLIAMENT');
                        }}
                        title={isJuniorMember ? "Available after winning party leadership" : "Parliamentary seats, coalitions and legislation"}
                        className={`px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all whitespace-nowrap ${
                          isJuniorMember
                            ? 'opacity-40 text-slate-500 cursor-not-allowed bg-slate-900/20'
                            : dashboardTab === 'PARLIAMENT'
                              ? 'bg-indigo-600 text-white shadow-sm cursor-pointer'
                              : darkMode ? 'text-slate-300 hover:bg-slate-800/60 cursor-pointer' : 'text-slate-700 hover:bg-slate-100 cursor-pointer'
                        }`}
                      >
                        <Landmark className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                        <span>Parliament & Bills</span>
                        {isJuniorMember && <Lock className="w-3 h-3 text-slate-500 shrink-0" />}
                      </button>

                      {/* 5. TREASURY & FINANCE */}
                      <button
                        id="tab-treasury-finance"
                        onClick={() => {
                          if (isJuniorMember) {
                            playSound('error');
                            setWarningAlert("🔒 Junior members do not have access to the official party treasury.");
                            return;
                          }
                          playSound('click');
                          setDashboardTab('FINANCE');
                        }}
                        title={isJuniorMember ? "Available after winning party leadership" : "Treasury reserves, campaign funds, and investments"}
                        className={`px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all whitespace-nowrap ${
                          isJuniorMember
                            ? 'opacity-40 text-slate-500 cursor-not-allowed bg-slate-900/20'
                            : dashboardTab === 'FINANCE'
                              ? 'bg-indigo-600 text-white shadow-sm cursor-pointer'
                              : darkMode ? 'text-slate-300 hover:bg-slate-800/60 cursor-pointer' : 'text-slate-700 hover:bg-slate-100 cursor-pointer'
                        }`}
                      >
                        <Coins className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                        <span>Treasury & Finance</span>
                        {isJuniorMember && <Lock className="w-3 h-3 text-slate-500 shrink-0" />}
                      </button>

                      {/* 6. WORLD DIPLOMACY */}
                      <button
                        id="tab-world-diplomacy"
                        onClick={() => {
                          playSound('click');
                          setDashboardTab('DIPLOMACY');
                        }}
                        title="Global diplomacy, treaties, trade, and international relations"
                        className={`px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                          dashboardTab === 'DIPLOMACY' || dashboardTab === 'TACTICAL_MAP'
                            ? 'bg-cyan-600 text-white shadow-sm'
                            : darkMode ? 'text-slate-300 hover:bg-slate-800/60' : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <Globe className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                        <span>World Diplomacy</span>
                      </button>

                      {/* 7. WAR FRONTLINE (Active in Civil War, War Theater or when Sovereign Ruler) */}
                      {(() => {
                        const isAtWar = globalWars.some(w => !w.resolved && (w.attackerCountryId === selectedCountry.id || w.defenderCountryId === selectedCountry.id));
                        const hasMilitaryAccess = isCivilWarMode || isAtWar || permissions.canCommandMilitary;

                        return (
                          <button
                            id="tab-war-frontline"
                            onClick={() => {
                              if (!hasMilitaryAccess) {
                                playSound('error');
                                setWarningAlert("🕊️ Barış Dönemi & Seçim Kampanyası: Bu ülke şu anda barış dönemindedir ve aktif bir savaş bulunmamaktadır. Askeri komuta ve cephe yetkileri yalnızca iç savaş veya aktif savaş durumunda geçerlidir. Seçim kampanyanıza odaklanın!");
                                return;
                              }
                              playSound('click');
                              setDashboardTab('TACTICAL_BATTLE');
                            }}
                            title={
                              !hasMilitaryAccess
                                ? "Ülke barış döneminde — Askeri cephe ve seferberlik yalnızca iç savaş veya savaş durumunda aktiftir"
                                : permissions.canCommandMilitary
                                  ? "Askeri cepheler ve taktik komuta"
                                  : "Askeri cephe gözetleme (Genelkurmay komutasında)"
                            }
                            className={`px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all whitespace-nowrap ${
                              !hasMilitaryAccess
                                ? 'opacity-40 text-slate-500 cursor-not-allowed bg-slate-900/20 border border-slate-800/40'
                                : dashboardTab === 'TACTICAL_BATTLE'
                                  ? 'bg-rose-600 text-white shadow-sm cursor-pointer'
                                  : darkMode ? 'text-slate-300 hover:bg-slate-800/60 cursor-pointer' : 'text-slate-700 hover:bg-slate-100 cursor-pointer'
                            }`}
                          >
                            <Swords className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                            <span>{u('tabWarFrontline')}</span>
                            {!hasMilitaryAccess ? (
                              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                PEACE
                              </span>
                            ) : !permissions.canCommandMilitary ? (
                              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                OBSERVER
                              </span>
                            ) : null}
                          </button>
                        );
                      })()}

                      {/* 8. MINISTRIES */}
                      <button
                        id="tab-ministries"
                        onClick={() => {
                          if (!permissions.canAppointMinisters) {
                            playSound('error');
                            setWarningAlert("🔒 Executive ministerial appointments require sovereign governing authority. Opposition candidates cannot appoint state ministers.");
                            return;
                          }
                          playSound('click');
                          setDashboardTab('CABINET');
                        }}
                        title={!permissions.canAppointMinisters ? "Executive governing authority required to appoint ministers" : "Executive ministries and ministerial appointments"}
                        className={`px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all whitespace-nowrap ${
                          !permissions.canAppointMinisters
                            ? 'opacity-40 text-slate-500 cursor-not-allowed bg-slate-900/20 border border-slate-800/40'
                            : dashboardTab === 'CABINET'
                              ? 'bg-indigo-600 text-white shadow-sm cursor-pointer'
                              : darkMode ? 'text-slate-300 hover:bg-slate-800/60 cursor-pointer' : 'text-slate-700 hover:bg-slate-100 cursor-pointer'
                        }`}
                      >
                        <Briefcase className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                        <span>Ministries</span>
                        {!permissions.canAppointMinisters && <Lock className="w-3 h-3 text-slate-500 shrink-0" />}
                      </button>

                      {/* 9. TAXES & ECONOMY */}
                      <button
                        id="tab-taxes-economy"
                        onClick={() => {
                          if (!permissions.canControlStateFinance) {
                            playSound('error');
                            setWarningAlert("🔒 Sovereign fiscal policy and taxation are directed by the sovereign government. Opposition parties manage campaign funds only.");
                            return;
                          }
                          playSound('click');
                          setDashboardTab('TAXATION');
                        }}
                        title={!permissions.canControlStateFinance ? "Sovereign governing authority required to set national tax policy" : "Sovereign fiscal policy, VAT, corporate and income taxes"}
                        className={`px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all whitespace-nowrap ${
                          !permissions.canControlStateFinance
                            ? 'opacity-40 text-slate-500 cursor-not-allowed bg-slate-900/20 border border-slate-800/40'
                            : dashboardTab === 'TAXATION'
                              ? 'bg-indigo-600 text-white shadow-sm cursor-pointer'
                              : darkMode ? 'text-slate-300 hover:bg-slate-800/60 cursor-pointer' : 'text-slate-700 hover:bg-slate-100 cursor-pointer'
                        }`}
                      >
                        <TrendingUp className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                        <span>Taxes & Economy</span>
                        {!permissions.canControlStateFinance && <Lock className="w-3 h-3 text-slate-500 shrink-0" />}
                      </button>

                      {/* 10. MILITARY READINESS */}
                      <button
                        id="tab-military-readiness"
                        onClick={() => {
                          if (!permissions.canCommandMilitary) {
                            playSound('error');
                            setWarningAlert("🔒 National military mobilization and defense readiness are commanded by the General Staff / Commander-in-Chief. Win the general election to command national defense.");
                            return;
                          }
                          playSound('click');
                          setDashboardTab('MILITARY');
                        }}
                        title={!permissions.canCommandMilitary ? "Sovereign military command authority required" : "Armed forces readiness, mobilization decrees and civil defense"}
                        className={`px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all whitespace-nowrap ${
                          !permissions.canCommandMilitary
                            ? 'opacity-40 text-slate-500 cursor-not-allowed bg-slate-900/20 border border-slate-800/40'
                            : dashboardTab === 'MILITARY'
                              ? 'bg-indigo-600 text-white shadow-sm cursor-pointer'
                              : darkMode ? 'text-slate-300 hover:bg-slate-800/60 cursor-pointer' : 'text-slate-700 hover:bg-slate-100 cursor-pointer'
                        }`}
                      >
                        <ShieldAlert className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                        <span>Military Readiness</span>
                        {!permissions.canCommandMilitary && <Lock className="w-3 h-3 text-slate-500 shrink-0" />}
                      </button>

                      {/* 11. WATCHDOGS */}
                      <button
                        id="tab-watchdogs"
                        onClick={() => {
                          if (!isRuling) {
                            playSound('error');
                            setWarningAlert("🔒 Unlocked after you win the election");
                            return;
                          }
                          playSound('click');
                          setDashboardTab('WATCHDOG');
                        }}
                        title={!isRuling ? "Unlocked after you win the election" : "Constitutional courts, state auditors and media oversight"}
                        className={`px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all whitespace-nowrap ${
                          !isRuling
                            ? 'opacity-40 text-slate-500 cursor-not-allowed bg-slate-900/20 border border-slate-800/40'
                            : dashboardTab === 'WATCHDOG'
                              ? 'bg-indigo-600 text-white shadow-sm cursor-pointer'
                              : darkMode ? 'text-slate-300 hover:bg-slate-800/60 cursor-pointer' : 'text-slate-700 hover:bg-slate-100 cursor-pointer'
                        }`}
                      >
                        <Scale className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                        <span>Watchdogs</span>
                        {!isRuling && <Lock className="w-3 h-3 text-slate-500 shrink-0" />}
                      </button>
                    </>
                  )}
                </div>

                {/* Persistent Chronicle Log Button */}
                <button
                  id="chronicle-log-btn"
                  onClick={() => {
                    playSound('click');
                    setShowEventHistoryModal(true);
                  }}
                  title="View complete chronicle history of resolved events"
                  className={`px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 border transition-all cursor-pointer shrink-0 ${
                    darkMode ? 'bg-slate-800/80 border-slate-700 text-indigo-300 hover:bg-slate-700' : 'bg-slate-100 border-slate-200 text-indigo-600 hover:bg-slate-200'
                  }`}
                >
                  <History className="w-3.5 h-3.5 shrink-0" />
                  <span>Chronicle Log ({eventHistory.length})</span>
                </button>
              </div>
            </div>

            {/* TAB WORKSPACE */}
            {activeDashboardTab === 'CAMPAIGN' && !isCivilWarMode && (
              <CampaignView
                country={selectedCountry}
                party={playerParty}
                onUpdateCountry={handleUpdateCountry}
                onUpdateParty={setPlayerParty}
                onSpendTurn={handleSpendTurn}
                darkMode={darkMode}
                scenario={selectedScenario}
              />
            )}

            {activeDashboardTab === 'PARLIAMENT' && !isCivilWarMode && (
              <ParliamentView
                country={selectedCountry}
                party={playerParty}
                onUpdateCountry={handleUpdateCountry}
                onUpdateParty={setPlayerParty}
                darkMode={darkMode}
                coalitions={coalitions}
                onUpdateCoalitions={setCoalitions}
                electionSeats={electionSeats}
                scenario={selectedScenario}
              />
            )}

            {activeDashboardTab === 'EVENTS_SITUATIONS' && !isCivilWarMode && selectedCountry && playerParty && (
              <StateEventsView
                country={selectedCountry}
                party={playerParty}
                situations={situations}
                onUpdateSituations={setSituations}
                onResolveSituationEarly={handleResolveSituationEarly}
                pendingCrisis={pendingCrisis}
                onResolveCrisis={handleResolveCrisis}
                onTriggerNewCrisis={handleTriggerNewCrisis}
                decisionHistory={decisionHistory}
                treasury={treasury}
                onUpdateTreasury={setTreasury}
                currency={getCurrency(selectedCountry.id)}
                darkMode={darkMode}
                onNavigateToMap={(mapType) => {
                  if (mapType === 'DIPLOMACY') setDashboardTab('DIPLOMACY');
                  else if (mapType === 'WAR_FRONT') setDashboardTab('TACTICAL_BATTLE');
                  else setDashboardTab(isCivilWarMode ? 'TACTICAL_BATTLE' : 'CAMPAIGN');
                  playSound('click');
                }}
              />
            )}

            {activeDashboardTab === 'CONGRESS' && !isCivilWarMode && (
              <CongressView
                country={selectedCountry}
                party={playerParty}
                onUpdateParty={setPlayerParty}
                onSpendTurn={() => {}}
                darkMode={darkMode}
                isJuniorMember={isJuniorMember}
                onWinLeadership={handleWinLeadership}
              />
            )}

            {activeDashboardTab === 'FINANCE' && selectedCountry && playerParty && (
              <FinanceView
                country={selectedCountry}
                party={playerParty}
                onUpdateCountry={handleUpdateCountry}
                onUpdateParty={setPlayerParty}
                darkMode={darkMode}
                isRuling={isRuling}
                treasury={treasury}
                onUpdateTreasury={setTreasury}
                isCivilWarMode={isCivilWarMode}
                canControlStateFinance={permissions.canControlStateFinance}
              />
            )}

            {activeDashboardTab === 'CABINET' && !isCivilWarMode && (
              <CabinetView
                country={selectedCountry}
                party={playerParty}
                cabinet={cabinet}
                onUpdateCabinet={setCabinet}
                treasury={treasury}
                onUpdateTreasury={setTreasury}
                darkMode={darkMode}
                coalitions={coalitions}
                scenario={selectedScenario}
              />
            )}

            {activeDashboardTab === 'DIPLOMACY' && (
              <DiplomacyView
                country={selectedCountry}
                party={playerParty}
                isRuling={isRuling}
                diplomaticRelations={diplomaticRelations}
                onUpdateRelations={handleUpdateRelations}
                treasury={treasury}
                onUpdateTreasury={setTreasury}
                influence={playerParty.influence}
                onUpdateInfluence={(inf) => setPlayerParty({ ...playerParty, influence: inf })}
                internationalReputation={internationalReputation}
                onUpdateReputation={setInternationalReputation}
                publicApprovalImpact={adjustPublicApproval}
                darkMode={darkMode}
                scenario={selectedScenario}
                freedomIndex={freedomIndex}
                countryIdeologies={customCountryIdeologies}
                countryFreedomScores={customCountryFreedomScores}
                foreignAidPackages={foreignAidPackages}
                onUpdateForeignAid={setForeignAidPackages}
                onNavigateToWar={() => {
                  setDashboardTab('TACTICAL_BATTLE');
                  playSound('click');
                }}
              />
            )}

            {activeDashboardTab === 'TAXATION' && !isCivilWarMode && (
              <GovernanceView
                country={selectedCountry}
                party={playerParty}
                isRuling={isRuling}
                onSetRuling={setIsRuling}
                taxRates={taxRates}
                onUpdateTaxRates={setTaxRates}
                investorConfidence={investorConfidence}
                onUpdateInvestorConfidence={setInvestorConfidence}
                treasury={treasury}
                onUpdateTreasury={setTreasury}
                inflation={inflation}
                onUpdateInflation={setInflation}
                freedomIndex={freedomIndex}
                onUpdateFreedomIndex={setFreedomIndex}
                bannedParties={bannedParties}
                onUpdateBannedParties={setBannedParties}
                civilWarRisk={civilWarRisk}
                onUpdateCivilWarRisk={setCivilWarRisk}
                publicApprovalImpact={adjustPublicApproval}
                darkMode={darkMode}
              />
            )}

            {activeDashboardTab === 'MILITARY' && !isCivilWarMode && (
              <MilitaryView
                country={selectedCountry}
                party={playerParty}
                treasury={treasury}
                onUpdateTreasury={setTreasury}
                civilWarRisk={civilWarRisk}
                onUpdateCivilWarRisk={setCivilWarRisk}
                freedomIndex={freedomIndex}
                onUpdateFreedomIndex={setFreedomIndex}
                publicApprovalImpact={adjustPublicApproval}
                darkMode={darkMode}
                isRuling={isRuling}
              />
            )}

            {activeDashboardTab === 'WATCHDOG' && !isCivilWarMode && (
              <CivicWatchdogView
                country={selectedCountry}
                party={playerParty}
                freedomIndex={freedomIndex}
                internationalReputation={internationalReputation}
                bannedPartiesCount={bannedParties.length}
                publicApprovalImpact={adjustPublicApproval}
                onUpdateReputation={setInternationalReputation}
                darkMode={darkMode}
              />
            )}

            {activeDashboardTab === 'TACTICAL_MAP' && selectedCountry && playerParty && (
              <TacticalOperationsMap
                country={selectedCountry}
                party={playerParty}
                civilWarRisk={civilWarRisk}
                freedomIndex={freedomIndex}
                internationalReputation={internationalReputation}
                countryIdeologies={customCountryIdeologies}
                countryFreedomScores={customCountryFreedomScores}
                diplomaticRelations={diplomaticRelations}
                scenario={selectedScenario}
                darkMode={darkMode}
              />
            )}

            {activeDashboardTab === 'TACTICAL_BATTLE' && (
              <TacticalBattleView
                country={selectedCountry}
                party={playerParty}
                civilWarRisk={civilWarRisk}
                treasury={treasury}
                onUpdateTreasury={setTreasury}
                diplomaticRelations={diplomaticRelations}
                onUpdateRelations={handleUpdateRelations}
                globalWars={globalWars}
                scenario={selectedScenario}
                darkMode={darkMode}
                isRuling={isRuling}
                canCommandMilitary={permissions.canCommandMilitary}
                onPoliticalStance={handleWarPoliticalStance}
                onAnnexProvinces={handleAnnexProvinces}
                onTurnAdvance={handleWarTurnAdvance}
                foreignAidPackages={foreignAidPackages}
                resolvedWarIds={resolvedWarIds}
                countryMode={currentCountryMode}
                onBattleFinished={(success: boolean) => {
                  if (success) {
                    setCivilWarRisk(5);
                    setWarningAlert("💥 STRATEGIC THEATER SECURED: National defense forces and deterrence operations successfully reinforced!");
                  } else {
                    setCivilWarRisk(prev => Math.min(100, prev + 15));
                    setWarningAlert("⚠️ DEFENSE ALERT: Hostile pressure detected. Fortify remaining national sectors!");
                  }
                  if (isCivilWarMode) {
                    if (success) {
                      // Post-war mode transition: transition country to electoral democracy and transfer territory & resources
                      const unifiedRegions = (selectedCountry.regions || []).map(r => ({
                        ...r,
                        controlledBy: playerParty.id,
                        ownerPartyId: playerParty.id,
                      }));
                      const postWarCountry = {
                        ...selectedCountry,
                        countryMode: 'electoral' as const,
                        civilWarResolved: true,
                        regions: unifiedRegions,
                      };
                      setSelectedCountry(postWarCountry);
                      setIsRuling(true);
                      setTreasury(prev => prev + 150000000);
                      setInternationalReputation(prev => Math.min(100, prev + 25));
                      setFreedomIndex(prev => Math.min(100, prev + 20));
                      setResolvedWarIds(prev => Array.from(new Set([...prev, 'CIVIL_WAR', `CIVIL_WAR_${selectedCountry.id}`, selectedCountry.id])));
                      setGlobalWars(prev => prev.map(w => {
                        const matchesId = Boolean(w.id && w.id.includes(selectedCountry.id));
                        const matchesName = Boolean(w.name && selectedCountry.name && w.name.toLowerCase().includes(selectedCountry.name.toLowerCase()));
                        const matchesTheater = Boolean(w.theaterLocation && selectedCountry.name && w.theaterLocation.toLowerCase().includes(selectedCountry.name.toLowerCase()));
                        const matchesBelligerentA = Boolean(w.belligerentsA && w.belligerentsA.includes(selectedCountry.id));
                        const matchesBelligerentB = Boolean(w.belligerentsB && w.belligerentsB.includes(selectedCountry.id));
                        if (matchesId || matchesName || matchesTheater || matchesBelligerentA || matchesBelligerentB) {
                          return { ...w, status: 'RESOLVED' as const };
                        }
                        return w;
                      }));
                      setEventHistory(prev => [
                        {
                          id: `civil_war_resolved_${Date.now()}`,
                          title: "National Constitutional Unification & Civil War Resolution",
                          date: `Turn ${campaignTurn} · 2026`,
                          description: `The armed conflict in ${selectedCountry.name} has concluded with full constitutional pacification. Civilian democratic governance, state ministries, and parliamentary elections are now fully restored.`,
                          category: "PEACE_ACCORD"
                        },
                        ...prev
                      ]);
                      setDashboardTab('PARLIAMENT');
                      setWarningAlert("🕊️ POST-WAR TRANSITION: Constitutional democracy restored! Civil war concluded and state governance unlocked.");
                    } else {
                      setDashboardTab('TACTICAL_BATTLE');
                    }
                  } else {
                    setDashboardTab('CAMPAIGN');
                  }
                }}
              />
            )}

          </div>
        ); })()}

        {/* PHASE 4: GENERAL RUN OF ELECTION DAY RESULTS */}
        {activeScreen === 'ELECTION_SIMULATOR' && selectedCountry && playerParty && (
          <ElectionSimulator
            country={selectedCountry}
            party={playerParty}
            onElectionFinished={handleElectionFinished}
            darkMode={darkMode}
            coalitions={coalitions}
            isAtWar={Object.values(diplomaticRelations).some((r: any) => r?.status === 'At War') || civilWarRisk > 40}
            militaryReadiness={Math.max(10, 100 - civilWarRisk)}
          />
        )}

        {/* EXTRAORDINARY PARTY CONGRESS CHALLENGE */}
        {activeScreen === 'PARTY_CONGRESS' && selectedCountry && playerParty && (
          <PartyCongressView
            country={selectedCountry}
            party={playerParty}
            onWinCongress={handleWinCongress}
            onBackToMap={() => {
              setIsJuniorMember(false);
              setActiveScreen('MAP');
            }}
            darkMode={darkMode}
          />
        )}

        {/* CIVIL WAR TACTICAL BATTLE ENGAGEMENT */}
        {activeScreen === 'TACTICAL_BATTLE' && selectedCountry && playerParty && (
          <TacticalBattleView
            country={selectedCountry}
            party={playerParty}
            civilWarRisk={civilWarRisk}
            treasury={treasury}
            onUpdateTreasury={setTreasury}
            darkMode={darkMode}
            isRuling={isRuling}
            diplomaticRelations={diplomaticRelations}
            onUpdateRelations={handleUpdateRelations}
            globalWars={globalWars}
            scenario={selectedScenario}
            onPoliticalStance={handleWarPoliticalStance}
            onAnnexProvinces={handleAnnexProvinces}
            onTurnAdvance={handleWarTurnAdvance}
            onBattleFinished={(success: boolean) => {
              if (success) {
                setCivilWarRisk(10);
                
                // Requirement 3: After a civil-war victory, the election roster comes from that country's real party list.
                // War factions are never converted into parties.
                const realParties = getRealPartiesForCountry(selectedCountry.id);
                if (realParties && realParties.length > 0) {
                  const updatedCountry: Country = {
                    ...selectedCountry,
                    countryMode: 'electoral',
                    civilWarResolved: true,
                    system: 'Constitutional Parliamentary Democracy',
                    rivals: realParties
                  };
                  setSelectedCountry(updatedCountry);
                  // Transform player's party to the leading authentic political party
                  setPlayerParty(realParties[0]);
                  setIsRuling(true);
                }

                setWarningAlert("💥 CONSTITUTIONAL VICTORY: Civil war hostilities have concluded. Sovereign democracy restored! Election roster loaded from the authentic national party list.");
                setActiveScreen('MAIN_DASHBOARD');
                setDashboardTab('CAMPAIGN');
              } else {
                setWarningAlert("💀 DEFEAT: After our military units were defeated, the rebels stormed the presidential palace and overthrew the government. You have lost control of the administration.");
                setActiveScreen('MAP');
                setSelectedCountry(null);
                setPlayerParty(null);
                setIsRuling(false);
              }
            }}
          />
        )}
      </main>

      {/* HOW TO PLAY MODAL overlay popup */}
      {showHowToPlay && (
        <div className="fixed inset-0 z-[100] h-full w-full bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className={`w-full max-w-2xl rounded-3xl border p-6 flex flex-col gap-4 animate-scale-up ${
            darkMode ? 'bg-slate-900 border-slate-850' : 'bg-white border-slate-200 shadow-2xl'
          }`}>
            <div className="flex justify-between items-center pb-3 border-b border-slate-500/10">
              <div className="flex items-center gap-2">
                <span className="text-2xl">📖</span>
                <h3 className="text-lg font-black font-mono uppercase tracking-wide">Burden of Sovereignty: How to Play</h3>
              </div>
              <button
                id="close-how-to-play"
                onClick={() => setShowHowToPlay(false)}
                className={`p-1.5 rounded-lg border transition-all hover:bg-red-500/10 ${
                  darkMode ? 'bg-slate-950 border-slate-800' : 'bg-white border-slate-100'
                }`}
              >
                <X className="w-5 h-5 text-rose-500" />
              </button>
            </div>

            <div className="text-xs space-y-4 max-h-[420px] overflow-y-auto pr-1 leading-relaxed">
              <div className="space-y-1.5">
                <h4 className="font-bold text-indigo-400">1. Paint the Map (Win Condition)</h4>
                <p className="text-slate-400">
                  All playable nations start in a neutral gray/grid pattern on the world map. When you select a country and win the majority of legislative seats on Election Day, it will illuminate with your political party's color! Your ultimate goal is to secure electoral victories across all playable nations.
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="font-bold text-indigo-400">2. Character Creation and setup</h4>
                <p className="text-slate-450">
                  When establishing your political party, you can distribute 12 Character Points across 4 critical leadership skills:
                </p>
                <ul className="list-disc list-inside space-y-1 pl-2 text-slate-400">
                  <li><strong>Charisma:</strong> Grows initial supporter turnout and strengthens delegate loyalty.</li>
                  <li><strong>Eloquence:</strong> Multiplies the positive vote share gains from successful rally speeches.</li>
                  <li><strong>Organization:</strong> Confers extra starting budget and minimizes weekly campaign headquarters expenses.</li>
                  <li><strong>Strategy:</strong> Enhances lobbying power and parliamentary control during critical assembly votes.</li>
                </ul>
              </div>

              <div className="space-y-1.5">
                <h4 className="font-bold text-indigo-400">3. Running Campaigns and Holding Rallies</h4>
                <p className="text-slate-400">
                  Travel to contested electoral districts to host Rallies. Answer critical public questions about economy, welfare, security, and environment. Choosing strategically aligned stances will sway different demographic groups (Workers, Youth, Nationalists, Bureaucrats) to your side.
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="font-bold text-indigo-400">4. Parliament and Legislative Control</h4>
                <p className="text-slate-400">
                  Sponsoring legislative bills in parliament builds broad political influence and popularity. If you lack the required seat plurality, spend Political Influence on lobbying delegates or deploy budget funds to ensure a YES vote.
                </p>
              </div>

              <div className="space-y-1.5">
                <h4 className="font-bold text-indigo-400">5. Party Convention and Loyalty</h4>
                <p className="text-slate-400">
                  If your delegates' loyalty drops below 45%, a vote of no confidence may trigger, locking you out of launching elections. Keep them satisfied by hosting conventions, gifting items, or negotiating backroom promises to refresh loyalty. You can also deploy tactical Decisions to unlock passive campaign upgrades.
                </p>
              </div>
            </div>

            <button
              id="confirm-how-to-play-close-btn"
              onClick={() => setShowHowToPlay(false)}
              className="w-full py-3.5 rounded-2xl bg-indigo-650 hover:bg-indigo-600 text-white font-bold text-xs shadow-lg cursor-pointer text-center"
            >
              Understood! Let's Campaign
            </button>
          </div>
        </div>
      )}

      {/* WARNING ALERT CUSTOM POPUP MODAL */}
      {warningAlert && (
        <div className="fixed inset-0 z-[120] h-full w-full bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className={`w-full max-w-md rounded-3xl border p-6 flex flex-col gap-5 items-center text-center animate-scale-up ${
            darkMode ? 'bg-slate-950 border-rose-500/30' : 'bg-white border-slate-200 shadow-2xl'
          }`}>
            <div className="p-4 rounded-full bg-rose-500/10 text-rose-500 animate-bounce">
              <AlertTriangle className="w-10 h-10" />
            </div>

            <div className="space-y-2">
              <h3 className={`text-lg font-black uppercase tracking-wide ${
                darkMode ? 'text-slate-100' : 'text-slate-900'
              }`}>
                ACCESS RESTRICTED
              </h3>
              <p className={`text-xs leading-relaxed ${
                darkMode ? 'text-slate-400' : 'text-slate-600'
              }`}>
                {warningAlert}
              </p>
            </div>

            <button
              onClick={() => {
                playSound('click');
                setWarningAlert(null);
              }}
              className="w-full py-3.5 rounded-2xl bg-rose-650 hover:bg-rose-600 text-white font-extrabold text-xs shadow-lg cursor-pointer text-center uppercase tracking-wider"
            >
              Close & Go Back
            </button>
          </div>
        </div>
      )}

      {/* CONFIRMATION POPUP MODAL */}
      {confirmModal && (
        <div className="fixed inset-0 z-[130] h-full w-full bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className={`w-full max-w-md rounded-3xl border p-6 flex flex-col gap-5 items-center text-center animate-scale-up ${
            darkMode ? 'bg-slate-950 border-indigo-500/30' : 'bg-white border-slate-200 shadow-2xl'
          }`}>
            <div className="p-4 rounded-full bg-indigo-500/10 text-indigo-450 animate-pulse">
              <HelpCircle className="w-10 h-10" />
            </div>

            <div className="space-y-2">
              <h3 className={`text-lg font-black uppercase tracking-wide ${
                darkMode ? 'text-slate-100' : 'text-slate-900'
              }`}>
                {confirmModal.title}
              </h3>
              <p className={`text-xs leading-relaxed ${
                darkMode ? 'text-slate-400' : 'text-slate-600'
              }`}>
                {confirmModal.message}
              </p>
            </div>

            <div className="w-full flex gap-3">
              <button
                onClick={() => {
                  playSound('click');
                  if (confirmModal.onCancel) {
                    confirmModal.onCancel();
                  } else {
                    setConfirmModal(null);
                  }
                }}
                className={`flex-1 py-3.5 rounded-2xl border font-bold text-xs uppercase tracking-wider cursor-pointer ${
                  darkMode 
                    ? 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-800' 
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                }`}
              >
                {confirmModal.cancelText || "Cancel"}
              </button>
              <button
                onClick={() => {
                  playSound('click');
                  confirmModal.onConfirm();
                }}
                className="flex-1 py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs shadow-lg cursor-pointer text-center uppercase tracking-wider transition-all"
              >
                {confirmModal.confirmText || "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ELECTION VICTORY / GOVERNING SUCCESS MODAL */}
      {showElectionSuccessModal && selectedCountry && playerParty && (
        <div className="fixed inset-0 z-[120] h-full w-full bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className={`w-full max-w-xl rounded-3xl border p-8 flex flex-col gap-6 items-center animate-scale-up ${
            darkMode ? 'bg-slate-950 border-emerald-500/30' : 'bg-white border-slate-200 shadow-2xl'
          }`}>
            
            {showPressConference && pressConferenceIndex < 3 ? (
              // Press Conference Steps
              (() => {
                const currentQ = activePressQuestions[pressConferenceIndex];

                if (!currentQ) return null;

                return (
                  <div className="w-full flex flex-col gap-5 text-left">
                    <div className="flex justify-between items-center pb-3 border-b border-slate-500/10">
                      <h4 className="text-xs font-mono font-bold tracking-wider text-emerald-400 flex items-center gap-2 uppercase">
                        <span className="animate-ping w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
                        LIVE PRESS CONFERENCE ({pressConferenceIndex + 1}/3)
                      </h4>
                      <span className="text-[10px] font-mono text-slate-500">PRESIDENTIAL DECREE</span>
                    </div>

                    <div className="flex items-center gap-3 bg-slate-900/50 p-3 rounded-2xl border border-slate-800">
                      <span className={`px-2.5 py-1 rounded-full font-mono font-bold text-xs border ${currentQ.color}`}>
                        {currentQ.avatar}
                      </span>
                    </div>

                    <p className="text-sm font-semibold text-slate-250 italic leading-relaxed border-l-2 border-emerald-500/40 pl-3">
                      "{currentQ.question}"
                    </p>

                    <div className="flex flex-col gap-2.5 mt-2">
                      <span className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-wider">SELECT YOUR RESPONSE:</span>
                      {currentQ.options.map((opt: any, oIdx: number) => (
                        <button
                          key={oIdx}
                          onClick={() => {
                            playSound('click');
                            setPressTreasuryBonus(prev => prev + (opt.treasuryBonus || 0));
                            setPressFreedomBonus(prev => prev + (opt.freedomBonus || 0));
                            setPressReputationBonus(prev => prev + (opt.reputationBonus || 0));
                            setPressConferenceIndex(prev => prev + 1);
                          }}
                          className="p-4 rounded-2xl bg-slate-900 border border-slate-800 hover:border-emerald-500/40 hover:bg-slate-850 text-slate-200 text-left transition-all hover:scale-[1.01] cursor-pointer"
                        >
                          <div className="font-bold text-xs text-slate-100">{opt.text}</div>
                          <div className="text-[10px] font-mono text-slate-400 mt-1 font-semibold flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-500 shrink-0"></span>
                            {opt.bonusDesc}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()
            ) : (
              // Final Step: Choice to Rule or Return
              <>
                <div className="p-5 rounded-full bg-emerald-500/10 text-emerald-500 animate-pulse">
                  <Award className="w-14 h-14" />
                </div>

                <div className="space-y-3 text-center">
                  <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-emerald-500/10 text-emerald-400">
                    Electoral Victory
                  </span>
                  <h3 className={`text-2xl font-black uppercase tracking-tight ${
                    darkMode ? 'text-slate-100' : 'text-slate-900'
                  }`}>
                    CONGRATULATIONS! {playerParty.name} WINS THE ELECTION!
                  </h3>
                  <p className={`text-sm leading-relaxed ${
                    darkMode ? 'text-slate-400' : 'text-slate-600'
                  }`}>
                    You have successfully concluded the press conference! The election results are now official. Would you like to immediately form your cabinet, appoint ministers, and begin making diplomatic and military decisions?
                  </p>

                  <div className="p-3.5 bg-slate-900/60 border border-slate-850 rounded-2xl flex flex-wrap gap-4 items-center justify-center text-xs font-mono max-w-sm mx-auto">
                    <div className="text-left">
                      <div className="text-slate-450 text-[10px]">TREASURY BONUS</div>
                      <div className="text-emerald-400 font-bold">+{(pressTreasuryBonus ?? 0).toLocaleString()} ₺</div>
                    </div>
                    <div className="border-l border-slate-800 h-6"></div>
                    <div className="text-left">
                      <div className="text-slate-450 text-[10px]">FREEDOM INDEX</div>
                      <div className="text-cyan-400 font-bold">+{pressFreedomBonus} Pts</div>
                    </div>
                  </div>
                </div>

                <div className="w-full flex flex-col gap-3">
                  <button
                    onClick={() => {
                      playSound('click');
                      handleFormCabinet();
                    }}
                    className="w-full py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow-lg cursor-pointer text-center uppercase tracking-widest transition-all"
                  >
                    Form Cabinet & Start Governing
                  </button>

                  <button
                    onClick={() => {
                      playSound('click');
                      handleReturnToMap();
                    }}
                    className={`w-full py-3.5 rounded-2xl font-bold text-xs cursor-pointer text-center uppercase tracking-widest transition-all border ${
                      darkMode ? 'bg-slate-900 border-slate-800 text-slate-400 hover:bg-slate-800' : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Return to World Map
                  </button>
                </div>
              </>
            )}

          </div>
        </div>
      )}

      {/* GOVERNANCE EVENT OVERLAY POPUP */}
      {currentEvent && (
        <div className="fixed inset-0 z-[130] h-full w-full bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className={`w-full max-w-lg rounded-3xl border p-8 flex flex-col gap-6 items-center text-center animate-scale-up ${
            darkMode ? 'bg-slate-950 border-indigo-500/30' : 'bg-white border-slate-200 shadow-2xl'
          }`}>
            <div className="p-4 rounded-full bg-indigo-500/10 text-indigo-400 animate-bounce">
              <Globe className="w-12 h-12" />
            </div>

            <div className="space-y-2">
              <span className="px-3 py-1 rounded-full text-[9px] font-mono font-bold uppercase tracking-widest bg-indigo-500/10 text-indigo-400">
                ⚠️ STATE GOVERNANCE ALERT • RANDOM EVENT
              </span>
              <h3 className={`text-xl font-black uppercase tracking-tight ${
                darkMode ? 'text-slate-100' : 'text-slate-900'
              }`}>
                {currentEvent.title}
              </h3>
              <p className={`text-xs leading-relaxed ${
                darkMode ? 'text-slate-400' : 'text-slate-600'
              }`}>
                {currentEvent.description}
              </p>
            </div>

            <div className="w-full flex flex-col gap-3">
              {currentEvent.options.map((opt, idx) => (
                <button
                  key={idx}
                  onClick={() => {
                    playSound('click');
                    opt.effect();
                    setCurrentEvent(null);
                  }}
                  className="w-full py-3.5 px-4 rounded-2xl bg-indigo-650 hover:bg-indigo-600 text-white font-bold text-xs shadow-md cursor-pointer text-left transition-all flex items-center justify-between group"
                >
                  <span>{opt.text}</span>
                  <span className="text-indigo-400 group-hover:translate-x-1 transition-transform">➔</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TIME PROGRESSION MODE SELECTION MODAL */}
      {false && showTimeModeModal && (   // tur atlama kaldırıldı: zaman modu seçimi yok, yalnızca gerçek zamanlı akış
        <div className="fixed inset-0 z-[140] h-full w-full bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in">
          <div className={`w-full max-w-lg rounded-3xl border p-7 flex flex-col gap-5 text-center animate-scale-up shadow-2xl ${
            darkMode ? 'bg-slate-950 border-indigo-500/30' : 'bg-white border-slate-200'
          }`}>
            <div className="mx-auto p-4 rounded-2xl bg-indigo-500/10 text-indigo-400">
              <Calendar className="w-10 h-10" />
            </div>

            <div className="space-y-1.5">
              <h3 className={`text-xl font-black uppercase tracking-tight ${
                darkMode ? 'text-slate-100' : 'text-slate-900'
              }`}>
                Zaman İlerleme Tipini Seçin
              </h3>
              <p className="text-xs text-indigo-400 font-medium">
                (Dilediğiniz zaman ayarlardan veya harita/panel üstünden değiştirebilirsiniz)
              </p>
              <p className={`text-xs mt-1 ${darkMode ? 'text-slate-400' : 'text-slate-600'}`}>
                Oyun boyunca siyasi takvim ve seçim sürecinin nasıl akmasını istersiniz?
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              {/* Option 1: Advance Week */}
              <button
                onClick={() => {
                  setTimeAdvanceMode('MANUAL');
                  setIsAutoPlayingTime(false);
                  setShowTimeModeModal(false);
                  playSound('click');
                }}
                className={`p-4 rounded-2xl border text-left flex flex-col gap-2 transition-all cursor-pointer group ${
                  timeAdvanceMode === 'MANUAL'
                    ? 'border-indigo-500 bg-indigo-500/10 ring-2 ring-indigo-500/20'
                    : darkMode
                    ? 'border-slate-800 bg-slate-900/60 hover:border-slate-700 hover:bg-slate-900'
                    : 'border-slate-200 bg-slate-50 hover:border-slate-300 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400">
                    <FastForward className="w-5 h-5" />
                  </div>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-bold">
                    Manuel
                  </span>
                </div>
                <div className="space-y-0.5">
                  <h4 className={`text-sm font-bold ${darkMode ? 'text-slate-100' : 'text-slate-900'}`}>
                    Advance Week
                  </h4>
                  <p className={`text-[11px] leading-tight ${darkMode ? 'text-slate-400' : 'text-slate-600'}`}>
                    Her hamlenizi planlayıp 'Advance Week' butonuna basarak hafta hafta ilerleyin.
                  </p>
                </div>
              </button>

              {/* Option 2: Flow Time */}
              <button
                onClick={() => {
                  setTimeAdvanceMode('FLOW');
                  setIsAutoPlayingTime(true);
                  setShowTimeModeModal(false);
                  playSound('click');
                }}
                className={`p-4 rounded-2xl border text-left flex flex-col gap-2 transition-all cursor-pointer group ${
                  timeAdvanceMode === 'FLOW'
                    ? 'border-amber-500 bg-amber-500/10 ring-2 ring-amber-500/20'
                    : darkMode
                    ? 'border-slate-800 bg-slate-900/60 hover:border-slate-700 hover:bg-slate-900'
                    : 'border-slate-200 bg-slate-50 hover:border-slate-300 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400">
                    <Play className="w-5 h-5" />
                  </div>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold">
                    Otomatik
                  </span>
                </div>
                <div className="space-y-0.5">
                  <h4 className={`text-sm font-bold ${darkMode ? 'text-slate-100' : 'text-slate-900'}`}>
                    Flow Time
                  </h4>
                  <p className={`text-[11px] leading-tight ${darkMode ? 'text-slate-400' : 'text-slate-600'}`}>
                    Zaman gerçek zamanlı aksın. 1x, 2x, 5x hız ve duraklatma seçenekleriyle yönetin.
                  </p>
                </div>
              </button>
            </div>

            <div className="pt-2">
              <button
                onClick={() => {
                  setShowTimeModeModal(false);
                  playSound('click');
                }}
                className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs uppercase tracking-wider cursor-pointer shadow-md"
              >
                Seçimi Onayla ve Başla
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dynamic Local and Global Event Modal & Chronicle */}
      {selectedCountry && playerParty && (
        <EventModal
          event={eventOpen ? activeDynamicEvent : null}
          onChooseOption={handleResolveDynamicEvent}
          playerReputation={internationalReputation}
          playerParty={playerParty}
          country={selectedCountry}
          currency={getCurrency(selectedCountry.id)}
          darkMode={darkMode}
          eventHistory={eventHistory}
          showHistoryModal={showEventHistoryModal}
          onCloseHistoryModal={() => setShowEventHistoryModal(false)}
        />
      )}

      {/* Universal Game Settings & Languages Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode(!darkMode)}
        muted={muted}
        onToggleMute={handleToggleMute}
        onResetProgress={resetAllProgress}
        initialTab={settingsTab}
        gameFlowMode="PAUSABLE_REALTIME"
        onChangeGameFlowMode={() => {}}
        simulationSpeed={timeSpeed}
        onChangeSimulationSpeed={(lvl) => setTimeSpeed(lvl)}
      />

      <EventToastStack toasts={toasts} onClose={(k) => setToasts(prev => prev.filter(x => x.key !== k))} darkMode={darkMode}
        pendingEvent={activeDynamicEvent && !eventOpen ? { title: activeDynamicEvent.title, icon: activeDynamicEvent.icon, onOpen: () => setEventOpen(true) } : null} />
      {selectedCountry && playerParty && activeScreen !== 'START_SCREEN' && activeScreen !== 'MAP' && activeScreen !== 'PARTY_CREATOR' && (
        <TimeHud
          dateLabel={gameDateOf(parseInt(selectedScenario) || 2026, isRuling, campaignTurn, rulingMonthsCount).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
          periodLabel={isRuling ? `${u('month')} ${rulingMonthsCount + 1}` : `${u('week')} ${campaignTurn} / ${selectedCountry.campaignTurns}`}
          playing={isAutoPlayingTime} onToggle={() => setIsAutoPlayingTime(v => !v)}
          speed={timeSpeed} onSpeed={(lvl) => setTimeSpeed(lvl as 1 | 2 | 3 | 4 | 5)}
          dayNight={hudDayNight} onDayNight={() => { const v = !hudDayNight; setHudDayNight(v); try { localStorage.setItem('ptp_daynight', v ? '1' : '0'); } catch (e) {} window.dispatchEvent(new CustomEvent('ptp-daynight', { detail: v })); }}
          darkMode={darkMode} />
      )}

      {/* Footer Copyright */}
      <footer className={`py-4 text-center text-xs ${darkMode ? 'text-slate-500' : 'text-slate-400'}`}>
        © 2026 Paths To Power. All rights reserved.
      </footer>
    </div>
  );
}
