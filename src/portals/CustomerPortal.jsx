import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Award,
  BellRing,
  CheckCircle2,
  ChevronDown,
  Clock,
  CreditCard,
  Crown,
  Flame,
  Gift,
  History,
  Home,
  Info,
  Leaf,
  LogIn,
  MapPin,
  MessageSquarePlus,
  Minus,
  PhoneCall,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Star,
  Store,
  Tag,
  ThumbsUp,
  Trash2,
  TrendingUp,
  User,
  UtensilsCrossed,
  X,
  Zap,
} from 'lucide-react';
import { BrandLogo, computeOrderTaxBreakdown, FormattedNumberInput, useStoreInfo } from '../components/SharedUI';
import FeedbackWorkspace from '../components/FeedbackWorkspace';
import { apiGet, apiPost, formatNumber, formatVND } from '../lib/api';
import { categoryDisplay, dishDisplayDesc, dishDisplayName, regionDisplay, tierDisplay, tKey } from '../lib/i18n';

function resolveOrderStage(order) {
  if (!order) return 0;
  const st = order.order_status || '';
  const kds = order.kds_status || '';
  if (st === 'Đã hủy') return -1;
  if (st === 'Hoàn thành') return 4;
  if (kds === 'Hoàn thành' || st === 'Sẵn sàng phục vụ') return 3;
  if (kds === 'Đang chế biến' || kds === 'Đã nhận' || st === 'Đang chế biến') return 2;
  if (st === 'Chờ nhân viên xác nhận') return 0;
  return 1;
}

function OrderProgressTimeline({ order, lang = 'vi' }) {
  const stage = resolveOrderStage(order);
  if (stage === -1) {
    return (
      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-50 border border-red-200 text-red-700 text-[11px] font-bold">
        <span className="w-2 h-2 rounded-full bg-red-500" />
        <span>{tKey(lang, 'stepCancelled')}</span>
      </div>
    );
  }
  const steps = [
    tKey(lang, 'stepWaiting'),
    tKey(lang, 'stepConfirmed'),
    tKey(lang, 'stepCooking'),
    tKey(lang, 'stepReady'),
    tKey(lang, 'stepCompleted'),
  ];
  return (
    <div className="pt-2 pb-1">
      <div className="relative flex items-start justify-between gap-1">
        <div className="absolute top-2.5 left-4 right-4 h-0.5 bg-[#E4DEC9] rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#16A34A] to-[#0B5B33] transition-all duration-500"
            style={{ width: `${(stage / (steps.length - 1)) * 100}%` }}
          />
        </div>
        {steps.map((label, idx) => {
          const done = idx < stage;
          const active = idx === stage;
          return (
            <div key={label} className="relative z-10 flex flex-col items-center text-center flex-1 min-w-0">
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-extrabold transition-all ${
                  done
                    ? 'bg-[#0E6B3C] text-white shadow-2xs'
                    : active
                    ? 'bg-[#0B5B33] text-white ring-4 ring-emerald-200/80'
                    : 'bg-white border-2 border-[#D8D1C2] text-gray-400'
                }`}
              >
                {done ? '✓' : idx + 1}
              </span>
              <span
                className={`mt-1 text-[11px] leading-tight px-0.5 ${
                  done || active ? 'font-bold text-[#0B5B33]' : 'font-medium text-gray-400'
                }`}
              >
                {label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function CustomerPortal({
  bootstrap,
  session,
  onOpenLogin,
  onQuickSwitchRole,
  onRefreshBootstrap,
  lang = 'vi',
  showToast,
}) {
  const storeInfo = useStoreInfo();
  const [navTab, setNavTab] = useState('home');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [regionFilter, setRegionFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('recommended');
  const [searchQuery, setSearchQuery] = useState('');
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [selectedDishModal, setSelectedDishModal] = useState(null);
  const [reviewDishModal, setReviewDishModal] = useState(null);
  const [reviewOrderDishes, setReviewOrderDishes] = useState([]);
  const [dishReviewsData, setDishReviewsData] = useState({
    reviews: [],
    summary: { avg_rating: 0, review_count: 0, distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 } },
  });
  const [loadingDishReviews, setLoadingDishReviews] = useState(false);
  const [reviewRating, setReviewRating] = useState(0);
  const [reviewHover, setReviewHover] = useState(0);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewAuthorName, setReviewAuthorName] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [showCallModal, setShowCallModal] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [callReason, setCallReason] = useState('Xin thêm dụng cụ (chén, đũa, khăn giấy)');

  const isLoggedMember = session?.account?.role_code === 'CUSTOMER';
  const [activeCustomerId, setActiveCustomerId] = useState(
    session?.customer?.id || (isLoggedMember ? 'KH001' : '')
  );
  const [customersList, setCustomersList] = useState([]);
  const [customerDetail, setCustomerDetail] = useState(null);

  const [channel, setChannel] = useState('Tại quán');
  const [tableId, setTableId] = useState('B02');
  const [cart, setCart] = useState([]);
  const [orderNote, setOrderNote] = useState('');
  const [selectedVoucher, setSelectedVoucher] = useState('');
  const [usePointsToggle, setUsePointsToggle] = useState(false);
  const [pointsInput, setPointsInput] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [lastPlacedOrder, setLastPlacedOrder] = useState(null);
  const [showMemberMenu, setShowMemberMenu] = useState(false);
  const [pointRulesHover, setPointRulesHover] = useState(false);
  const [pointRulesPinned, setPointRulesPinned] = useState(false);
  const showPointRules = pointRulesHover || pointRulesPinned;
  const [heroDishIdx, setHeroDishIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [recommendSeed, setRecommendSeed] = useState(0);
  const [ordersViewMode, setOrdersViewMode] = useState('orders');
  const memberMenuRef = useRef(null);

  useEffect(() => {
    const onDocClick = (e) => {
      if (memberMenuRef.current && !memberMenuRef.current.contains(e.target)) {
        setShowMemberMenu(false);
        setPointRulesHover(false);
        setPointRulesPinned(false);
      }
    };
    const onEsc = (e) => {
      if (e.key === 'Escape') {
        setShowMemberMenu(false);
        setPointRulesHover(false);
        setPointRulesPinned(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onEsc);
    };
  }, []);

  useEffect(() => {
    if (session?.customer?.id) {
      setActiveCustomerId(session.customer.id);
    } else if (session?.account?.role_code === 'CUSTOMER' && !activeCustomerId) {
      setActiveCustomerId('KH001');
    }
  }, [session]);

  useEffect(() => {
    apiGet('/api/customers')
      .then((d) => setCustomersList(d.customers || []))
      .catch(() => {});
  }, []);

  const refreshCustomerDetail = async (cid = activeCustomerId) => {
    if (!cid) {
      setCustomerDetail(null);
      return;
    }
    try {
      const d = await apiGet(`/api/customers/${cid}`);
      setCustomerDetail(d);
    } catch {
      setCustomerDetail(null);
    }
  };

  useEffect(() => {
    refreshCustomerDetail(activeCustomerId);
    const timer = setInterval(() => {
      if (activeCustomerId) refreshCustomerDetail(activeCustomerId);
    }, 10000);
    return () => clearInterval(timer);
  }, [activeCustomerId]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (reviewDishModal) setReviewDishModal(null);
        else if (selectedDishModal) setSelectedDishModal(null);
        else if (showFeedbackModal) setShowFeedbackModal(false);
        else if (showCallModal) setShowCallModal(false);
        else if (cartDrawerOpen) setCartDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [reviewDishModal, selectedDishModal, showFeedbackModal, showCallModal, cartDrawerOpen]);

  const fetchReviewsForDish = async (dishId) => {
    setLoadingDishReviews(true);
    try {
      const res = await apiGet(`/api/dish-reviews?menu_item_id=${encodeURIComponent(dishId)}`);
      setDishReviewsData({
        reviews: res.reviews || [],
        summary: res.summary || { avg_rating: 0, review_count: 0, distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 } },
      });
    } catch {
      setDishReviewsData({
        reviews: [],
        summary: { avg_rating: 0, review_count: 0, distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 } },
      });
    } finally {
      setLoadingDishReviews(false);
    }
  };

  const openDishReviewModal = (dish, relatedDishes = []) => {
    if (!dish) return;
    setReviewDishModal(dish);
    setReviewOrderDishes(relatedDishes);
    setReviewRating(0);
    setReviewHover(0);
    setReviewComment('');
    setReviewAuthorName(customerDetail?.customer?.name || '');
    fetchReviewsForDish(dish.id);
  };

  const handleSubmitDishReview = async (e) => {
    e.preventDefault();
    if (!reviewDishModal) return;
    if (!reviewRating || reviewRating < 1) {
      showToast(
        lang === 'en'
          ? 'Please select a star rating (1–5★) before submitting.'
          : 'Vui lòng chọn số sao (1–5★) trước khi gửi đánh giá.',
        'error'
      );
      return;
    }
    setSubmittingReview(true);
    try {
      const res = await apiPost('/api/dish-reviews', {
        menu_item_id: reviewDishModal.id,
        customer_id: activeCustomerId || '',
        customer_name: reviewAuthorName.trim() || customerDetail?.customer?.name || 'Khách hàng Bếp Việt',
        rating: reviewRating,
        comment: reviewComment.trim(),
      });
      const submittedStars = reviewRating;
      setReviewRating(0);
      setReviewHover(0);
      setReviewComment('');
      if (res.review && res.summary) {
        setDishReviewsData((prev) => ({
          reviews: [res.review, ...(prev.reviews || [])],
          summary: res.summary,
        }));
      } else {
        await fetchReviewsForDish(reviewDishModal.id);
      }
      if (onRefreshBootstrap) await onRefreshBootstrap();
      showToast(
        lang === 'en'
          ? `Thank you for rating "${dishDisplayName(reviewDishModal, lang)}" ${submittedStars}★!`
          : `Cảm ơn bạn đã đánh giá ${submittedStars}★ cho món "${dishDisplayName(reviewDishModal, lang)}"!`
      );
    } catch (err) {
      showToast(err.message || 'Không thể gửi đánh giá lúc này.', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  const menu = bootstrap?.menu || [];
  const tables = bootstrap?.tables || [];
  const vouchers = bootstrap?.vouchers || [];

  const menuById = useMemo(() => {
    const m = {};
    for (const item of menu) m[item.id] = item;
    return m;
  }, [menu]);

  const filteredMenu = useMemo(() => {
    const list = menu.filter((item) => {
      if (item.status !== 'Đang bán') return false;
      if (categoryFilter === 'VEG' && !item.is_vegetarian) return false;
      if (categoryFilter !== 'ALL' && categoryFilter !== 'VEG' && item.category !== categoryFilter) {
        return false;
      }
      if (regionFilter !== 'ALL' && item.region !== regionFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const enName = dishDisplayName(item, 'en').toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          enName.includes(q) ||
          item.id.toLowerCase().includes(q) ||
          (item.description || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
    const sorted = [...list];
    if (sortBy === 'price_asc') {
      sorted.sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
    } else if (sortBy === 'price_desc') {
      sorted.sort((a, b) => Number(b.price || 0) - Number(a.price || 0));
    } else if (sortBy === 'name_asc') {
      sorted.sort((a, b) => dishDisplayName(a, lang).localeCompare(dishDisplayName(b, lang), lang === 'en' ? 'en' : 'vi'));
    } else {
      sorted.sort((a, b) => Number(b.sold_30d || 0) - Number(a.sold_30d || 0));
    }
    return sorted;
  }, [menu, categoryFilter, regionFilter, searchQuery, sortBy, lang]);

  const cartEnriched = useMemo(() => {
    return cart
      .map((c) => {
        const dish = menuById[c.menu_item_id];
        if (!dish) return null;
        return { ...c, dish, lineTotal: dish.price * c.qty };
      })
      .filter(Boolean);
  }, [cart, menuById]);

  const subtotal = useMemo(() => cartEnriched.reduce((sum, item) => sum + item.lineTotal, 0), [cartEnriched]);

  const activeVoucherObj = useMemo(() => {
    if (!selectedVoucher) return null;
    return vouchers.find((v) => v.code.toUpperCase() === selectedVoucher.trim().toUpperCase()) || null;
  }, [selectedVoucher, vouchers]);

  const voucherDiscount = useMemo(() => {
    if (!activeVoucherObj) return 0;
    if (subtotal < Number(activeVoucherObj.min_order_value || 0)) return 0;
    return Number(activeVoucherObj.discount_value || 0);
  }, [activeVoucherObj, subtotal]);

  const availablePoints = Number(customerDetail?.customer?.points_available || 0);
  const maxRedeemablePoints = Math.max(0, Math.min(availablePoints, subtotal - voucherDiscount));

  useEffect(() => {
    if (usePointsToggle) {
      setPointsInput((prev) => (prev > 0 ? Math.min(prev, maxRedeemablePoints) : Math.min(15000, maxRedeemablePoints)));
    } else {
      setPointsInput(0);
    }
  }, [usePointsToggle, maxRedeemablePoints]);

  const pointsDiscount =
    usePointsToggle && activeCustomerId ? Math.min(Number(pointsInput || 0), maxRedeemablePoints) : 0;
  const cartTax = computeOrderTaxBreakdown(
    subtotal,
    voucherDiscount + pointsDiscount,
    storeInfo.serviceFeeRate,
    storeInfo.vatRate
  );
  const serviceFeeAmount = cartTax.serviceFeeAmount;
  const vatAmount = cartTax.vatAmount;
  const totalPayable = cartTax.totalPayable;
  const projectedPoints = Math.floor(totalPayable / 50);

  const addToCart = (dishId) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.menu_item_id === dishId);
      if (existing) {
        return prev.map((i) => (i.menu_item_id === dishId ? { ...i, qty: i.qty + 1 } : i));
      }
      return [...prev, { menu_item_id: dishId, qty: 1, item_note: '' }];
    });
    const dish = menuById[dishId];
    if (dish) showToast(`${lang === 'en' ? 'Added' : 'Đã thêm'} "${dishDisplayName(dish, lang)}"`);
  };

  const updateCartQty = (dishId, delta) => {
    setCart((prev) =>
      prev.map((i) => (i.menu_item_id === dishId ? { ...i, qty: i.qty + delta } : i)).filter((i) => i.qty > 0)
    );
  };

  const updateCartNote = (dishId, note) => {
    setCart((prev) => prev.map((i) => (i.menu_item_id === dishId ? { ...i, item_note: note } : i)));
  };

  const removeFromCart = (dishId) => {
    setCart((prev) => prev.filter((i) => i.menu_item_id !== dishId));
  };

  const activeMenuList = useMemo(
    () => menu.filter((item) => item.status === 'Đang bán'),
    [menu]
  );

  // Sorted customer orders strictly newest first (created_at DESC, id DESC)
  const sortedCustomerOrders = useMemo(() => {
    return [...(customerDetail?.orders || [])].sort(
      (a, b) =>
        String(b.created_at || '').localeCompare(String(a.created_at || '')) ||
        String(b.id || '').localeCompare(String(a.id || ''))
    );
  }, [customerDetail]);

  // Flat list of dishes ordered by this customer, strictly newest ordered first
  const recentOrderedDishesFlat = useMemo(() => {
    const rows = [];
    for (const ord of sortedCustomerOrders) {
      if (ord.order_status === 'Đã hủy') continue;
      for (const it of ord.items || []) {
        const dish = menuById[it.menu_item_id] || null;
        rows.push({
          key: `${ord.id}-${it.menu_item_id}-${it.id || rows.length}`,
          orderId: ord.id,
          createdAt: ord.created_at || '',
          channel: ord.channel || '',
          tableId: ord.table_id || '',
          orderStatus: ord.order_status || '',
          dishId: it.menu_item_id,
          dishName: dish ? dishDisplayName(dish, lang) : it.menu_item_name,
          imageUrl: dish?.image_url || '',
          price: Number(it.unit_price || dish?.price || 0),
          qty: Number(it.qty || 1),
          dish,
        });
      }
    }
    return rows;
  }, [sortedCustomerOrders, menuById, lang]);

  // 1. Lịch sử mua lại món cũ (Sorted strictly by newest ordered dish first!)
  const pastPurchaseData = useMemo(() => {
    const orders = sortedCustomerOrders.filter((o) => o.order_status !== 'Đã hủy');
    const counts = new Map();
    for (const ord of orders) {
      for (const it of ord.items || []) {
        const id = it.menu_item_id;
        const dish = menuById[id];
        if (!dish || dish.status !== 'Đang bán') continue;
        const existing = counts.get(id) || {
          dish,
          orderCount: 0,
          totalQty: 0,
          lastOrderDate: ord.created_at || '',
          lastOrderId: ord.id,
        };
        existing.orderCount += 1;
        existing.totalQty += Number(it.qty || 1);
        if ((ord.created_at || '') > existing.lastOrderDate) {
          existing.lastOrderDate = ord.created_at || '';
          existing.lastOrderId = ord.id;
        }
        counts.set(id, existing);
      }
    }
    const items = Array.from(counts.values()).sort(
      (a, b) =>
        b.lastOrderDate.localeCompare(a.lastOrderDate) ||
        b.orderCount - a.orderCount ||
        b.totalQty - a.totalQty
    );
    const latestOrder = orders.find((o) => (o.items || []).some((it) => menuById[it.menu_item_id]?.status === 'Đang bán')) || null;
    return { items: items.slice(0, 8), latestOrder, totalPastOrders: orders.length };
  }, [sortedCustomerOrders, menuById]);

  const reorderOrderItems = (ord) => {
    if (!ord) return;
    const validItems = (ord.items || []).filter((it) => menuById[it.menu_item_id]?.status === 'Đang bán');
    if (validItems.length === 0) return;
    setCart((prev) => {
      const next = [...prev];
      for (const it of validItems) {
        const qtyToAdd = Math.max(1, Number(it.qty || 1));
        const idx = next.findIndex((c) => c.menu_item_id === it.menu_item_id);
        if (idx >= 0) {
          next[idx] = { ...next[idx], qty: next[idx].qty + qtyToAdd };
        } else {
          next.push({ menu_item_id: it.menu_item_id, qty: qtyToAdd, item_note: '' });
        }
      }
      return next;
    });
    setCartDrawerOpen(true);
    showToast(
      lang === 'en'
        ? `Re-added ${validItems.length} dishes from order #${ord.id}!`
        : `Đã thêm lại ${validItems.length} món từ đơn #${ord.id} vào giỏ hàng!`
    );
  };

  const reorderLastOrder = () => reorderOrderItems(pastPurchaseData.latestOrder);

  // 2. Combo Khuyến Mãi (Real Menu Bundles + Auto Voucher Pairing)
  const promoCombos = useMemo(() => {
    const sortedVouchers = [...vouchers].sort((a, b) => Number(b.discount_value || 0) - Number(a.discount_value || 0));
    const pickVoucherForTotal = (total) => {
      const eligible = sortedVouchers.find((v) => total >= Number(v.min_order_value || 0));
      return eligible || sortedVouchers[sortedVouchers.length - 1] || null;
    };

    const defs = [
      {
        id: 'CB01',
        title: lang === 'en' ? 'Hearty Lunch Combo' : 'Combo Trưa Trọn Vị',
        badge: lang === 'en' ? 'Most Popular' : 'Bán chạy nhất',
        subtitle: lang === 'en' ? '1 Main • 1 Crispy Roll • 1 Drink' : '1 Món chính • 1 Khai vị giòn • 1 Nước mát',
        accent: 'from-emerald-600 to-teal-700',
        items: [
          { id: 'MC03', qty: 1 },
          { id: 'MP02', qty: 1 },
          { id: 'NU02', qty: 1 },
        ],
      },
      {
        id: 'CB02',
        title: lang === 'en' ? 'Hanoi Morning Pho Set' : 'Combo Phở Sáng Hà Nội',
        badge: lang === 'en' ? 'Morning Hit' : 'Ưa chuộng buổi sáng',
        subtitle: lang === 'en' ? 'Rare Beef Pho • Spring Rolls • Coffee' : 'Phở bò tái • Gỏi cuốn • Cà phê sữa đá',
        accent: 'from-amber-600 to-orange-600',
        items: [
          { id: 'MC01', qty: 1 },
          { id: 'MP01', qty: 1 },
          { id: 'NU01', qty: 1 },
        ],
      },
      {
        id: 'CB03',
        title: lang === 'en' ? 'Duo 3-Region Feast (2 Pax)' : 'Combo Đôi 3 Miền (2 Người)',
        badge: lang === 'en' ? 'Best Value' : 'Tiết kiệm lớn',
        subtitle: lang === 'en' ? '2 Mains • Grilled Skewers • 2 Drinks' : '2 Món chính • Nem nướng • 2 Nước sâm',
        accent: 'from-rose-600 to-red-600',
        items: [
          { id: 'MC02', qty: 1 },
          { id: 'MC04', qty: 1 },
          { id: 'MP06', qty: 1 },
          { id: 'NU03', qty: 2 },
        ],
      },
      {
        id: 'CB04',
        title: lang === 'en' ? 'Light & Refreshing Combo' : 'Combo Thanh Mát Nhẹ Bụng',
        badge: lang === 'en' ? 'Healthy Pick' : 'Thanh mát • Nhẹ bụng',
        subtitle: lang === 'en' ? 'Crispy Tofu • Greens • Drink • Dessert' : 'Đậu hũ sả ớt • Rau xào • Rau má • Chè sen',
        accent: 'from-teal-600 to-emerald-700',
        items: [
          { id: 'MP07', qty: 1 },
          { id: 'MP04', qty: 1 },
          { id: 'NU04', qty: 1 },
          { id: 'TM02', qty: 1 },
        ],
      },
    ];

    return defs
      .map((def) => {
        const resolvedItems = def.items
          .map((it) => ({ ...it, dish: menuById[it.id] }))
          .filter((it) => it.dish && it.dish.status === 'Đang bán');
        if (resolvedItems.length < 2) return null;
        const originalTotal = resolvedItems.reduce((s, it) => s + Number(it.dish.price || 0) * it.qty, 0);
        const matchedVoucher = pickVoucherForTotal(originalTotal);
        const discount = matchedVoucher && originalTotal >= Number(matchedVoucher.min_order_value || 0)
          ? Number(matchedVoucher.discount_value || 0)
          : 0;
        return {
          ...def,
          resolvedItems,
          originalTotal,
          discount,
          promoTotal: Math.max(0, originalTotal - discount),
          voucherCode: discount > 0 ? matchedVoucher.code : '',
        };
      })
      .filter(Boolean);
  }, [menuById, vouchers, lang]);

  const addComboToCart = (combo) => {
    setCart((prev) => {
      const next = [...prev];
      for (const it of combo.resolvedItems) {
        const idx = next.findIndex((c) => c.menu_item_id === it.id);
        if (idx >= 0) {
          next[idx] = { ...next[idx], qty: next[idx].qty + it.qty };
        } else {
          next.push({ menu_item_id: it.id, qty: it.qty, item_note: '' });
        }
      }
      return next;
    });
    if (combo.voucherCode) {
      setSelectedVoucher(combo.voucherCode);
    }
    showToast(
      combo.voucherCode
        ? `Đã thêm "${combo.title}" & tự áp dụng mã ${combo.voucherCode} (-${formatVND(combo.discount)})!`
        : `Đã thêm "${combo.title}" vào giỏ hàng!`
    );
  };

  // 3. Best Sale (Top 4 selling dishes live from SQLite sold_30d)
  const bestSellerDishes = useMemo(() => {
    return [...activeMenuList]
      .sort((a, b) => Number(b.sold_30d || 0) - Number(a.sold_30d || 0))
      .slice(0, 4);
  }, [activeMenuList]);

  // 4. Gợi ý món (Smart cart-pairing & meal-completion suggestions)
  const suggestedMeta = useMemo(() => {
    const cartIds = new Set(cart.map((c) => c.menu_item_id));
    const cartCategories = new Set(cart.map((c) => menuById[c.menu_item_id]?.category).filter(Boolean));
    const hasMain = cartCategories.has('Món chính');
    const hasDrink = cartCategories.has('Nước uống');
    const hasDessert = cartCategories.has('Tráng miệng');

    const pickByCat = (cat, limit, reasonVi, reasonEn) =>
      activeMenuList
        .filter((d) => d.category === cat && !cartIds.has(d.id))
        .sort((a, b) => Number(b.sold_30d || 0) - Number(a.sold_30d || 0))
        .slice(0, limit)
        .map((dish) => ({ dish, reason: lang === 'en' ? reasonEn : reasonVi }));

    const picks = [];
    if (hasMain) {
      picks.push(...pickByCat('Món phụ/Khai vị', 1, 'Ăn kèm cực hợp', 'Great side pairing'));
      if (!hasDrink) picks.push(...pickByCat('Nước uống', 2, 'Giải nhiệt mát lạnh', 'Cooling drink'));
      else picks.push(...pickByCat('Nước uống', 1, 'Uống thêm mát vị', 'Refreshing sip'));
      if (!hasDessert) picks.push(...pickByCat('Tráng miệng', 1, 'Tráng miệng tròn bữa', 'Sweet finish'));
    } else {
      picks.push(...pickByCat('Món chính', 1, 'Món chính đậm vị', 'Hearty main'));
      picks.push(...pickByCat('Món phụ/Khai vị', 1, 'Khai vị giòn ngon', 'Crispy starter'));
      picks.push(...pickByCat('Nước uống', 1, 'Nước uống thanh mát', 'Fresh beverage'));
      picks.push(...pickByCat('Tráng miệng', 1, 'Chè ngọt thanh mát', 'Light dessert'));
    }

    // Fill up to 4 cleanly if any bucket was exhausted
    const usedIds = new Set(picks.map((p) => p.dish.id));
    for (const d of activeMenuList) {
      if (picks.length >= 4) break;
      if (!usedIds.has(d.id) && !cartIds.has(d.id)) {
        picks.push({ dish: d, reason: lang === 'en' ? 'Great match' : 'Kết hợp tròn vị' });
        usedIds.add(d.id);
      }
    }

    const subtitle = hasMain
      ? lang === 'en'
        ? 'Sides, drinks & desserts paired with dishes in your cart'
        : 'Món ăn kèm, nước mát & tráng miệng hợp vị với giỏ hàng của bạn'
      : lang === 'en'
      ? 'Balanced Vietnamese meal pairing for today'
      : 'Gợi ý phối món cân bằng cho bữa ăn tròn vị hôm nay';

    return { items: picks.slice(0, 4), subtitle };
  }, [activeMenuList, cart, menuById, lang]);

  // 5. Đề xuất món (Personalized discovery — dishes customer hasn't tried yet, refreshable!)
  const recommendedDishes = useMemo(() => {
    const boughtIds = new Set(pastPurchaseData.items.map((p) => p.dish.id));
    const cartIds = new Set(cart.map((c) => c.menu_item_id));
    const freshPool = activeMenuList
      .filter((d) => !boughtIds.has(d.id) && !cartIds.has(d.id))
      .sort((a, b) => Number(b.sold_30d || 0) - Number(a.sold_30d || 0));
    const pool = freshPool.length >= 4 ? freshPool : [...activeMenuList].sort((a, b) => Number(b.sold_30d || 0) - Number(a.sold_30d || 0));
    if (pool.length === 0) return [];
    const offset = (recommendSeed * 4) % pool.length;
    const picked = [];
    for (let i = 0; i < Math.min(4, pool.length); i += 1) {
      const dish = pool[(offset + i) % pool.length];
      const tag = !boughtIds.has(dish.id)
        ? lang === 'en'
          ? 'New to Try'
          : 'Mới nên thử'
        : lang === 'en'
        ? 'Chef Recommend'
        : 'Bếp trưởng đề xuất';
      picked.push({ dish, tag });
    }
    return picked;
  }, [activeMenuList, pastPurchaseData.items, cart, recommendSeed, lang]);

  const handleSubmitOrderRequest = async () => {
    if (cartEnriched.length === 0) {
      showToast(lang === 'en' ? 'Your cart is empty!' : 'Vui lòng chọn món ăn trước khi gửi yêu cầu!', 'error');
      return;
    }
    if (selectedVoucher && activeVoucherObj && subtotal < activeVoucherObj.min_order_value) {
      showToast(
        `Mã ${activeVoucherObj.code} cần đơn tối thiểu ${formatVND(activeVoucherObj.min_order_value)}`,
        'error'
      );
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiPost('/api/orders/customer-request', {
        table_id: tableId,
        channel,
        customer_id: activeCustomerId || '',
        items: cartEnriched.map((c) => ({
          menu_item_id: c.menu_item_id,
          qty: c.qty,
          item_note: c.item_note,
        })),
        voucher_code: voucherDiscount > 0 ? activeVoucherObj.code : '',
        points_used: pointsDiscount,
        note: orderNote,
      });
      setLastPlacedOrder(res.order);
      setCart([]);
      setOrderNote('');
      setUsePointsToggle(false);
      setSelectedVoucher('');
      setCartDrawerOpen(false);
      await refreshCustomerDetail();
      onRefreshBootstrap && onRefreshBootstrap();
      showToast(`Đã gửi yêu cầu đơn #${res.order.id}! Nhân viên đang tới xác nhận món.`);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendStaffCall = async () => {
    try {
      await apiPost('/api/staff-calls', {
        table_id: tableId,
        customer_id: activeCustomerId || '',
        order_id: lastPlacedOrder?.id || '',
        content: callReason,
      });
      setShowCallModal(false);
      await refreshCustomerDetail();
      showToast(`Đã gửi yêu cầu hỗ trợ tới Nhân viên phục vụ (${tableId})!`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleFastForward60m = async () => {
    if (!activeCustomerId) return;
    try {
      const res = await apiPost(`/api/customers/${activeCustomerId}/fast-forward-points`, {});
      await refreshCustomerDetail();
      showToast(`Đã mở khóa ${res.unlocked} giao dịch điểm mới vào số dư khả dụng!`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const categoryCards = [
    { id: 'ALL', label: tKey(lang, 'allDishes'), short: tKey(lang, 'allDishes'), img: '/images/dishes/MC01.png' },
    { id: 'Món chính', label: tKey(lang, 'catMain'), short: tKey(lang, 'catMain'), img: '/images/dishes/MC03.png' },
    { id: 'Món phụ/Khai vị', label: tKey(lang, 'catSide'), short: tKey(lang, 'catSide'), img: '/images/dishes/MP01.png' },
    { id: 'Nước uống', label: tKey(lang, 'catDrink'), short: tKey(lang, 'catDrink'), img: '/images/dishes/NU01.png' },
    { id: 'Tráng miệng', label: tKey(lang, 'catDessert'), short: tKey(lang, 'catDessert'), img: '/images/dishes/TM01.png' },
    { id: 'VEG', label: tKey(lang, 'catVeg'), short: tKey(lang, 'catVeg'), img: '/images/dishes/MP07.png' },
  ];

  const featuredPho = menuById['MC01'] || menu[0];

  const heroSlides = useMemo(() => {
    const preferredIds = ['MC01', 'MC02', 'MC03', 'MC04', 'MC05', 'MC06', 'MP02', 'MC10'];
    const picked = preferredIds
      .map((id) => menuById[id])
      .filter((d) => d && d.status === 'Đang bán' && d.image_url);
    if (picked.length >= 4) return picked;
    const activeWithImg = menu.filter((d) => d.status === 'Đang bán' && d.image_url);
    if (activeWithImg.length > 0) return activeWithImg.slice(0, 8);
    return [{ id: 'MC01', name: 'Phở bò tái', image_url: '/images/dishes/MC01.png' }];
  }, [menu, menuById]);

  useEffect(() => {
    if (heroSlides.length <= 1 || heroPaused) return undefined;
    const timer = setInterval(() => {
      setHeroDishIdx((prev) => (prev + 1) % heroSlides.length);
    }, 3000);
    return () => clearInterval(timer);
  }, [heroSlides.length, heroPaused]);

  const currentHeroDish = heroSlides[heroDishIdx % heroSlides.length] || heroSlides[0];

  return (
    <div className="min-h-[calc(100vh-36px)] bg-[#FBF8F3] text-[#1A2E22] flex flex-col">
      {/* Crisp Responsive Sticky Header — Translucent Emerald Glassmorphism with Drop Shadow */}
      <header className="sticky top-[36px] z-30 bg-gradient-to-r from-[#095931]/78 via-[#107B45]/74 to-[#0B6237]/78 backdrop-blur-xl backdrop-saturate-150 border-t border-emerald-300/20 border-b border-emerald-200/35 shadow-[0_12px_32px_-6px_rgba(6,52,28,0.42),0_4px_14px_-2px_rgba(16,122,69,0.28)]">
        <div className="max-w-[1440px] mx-auto px-2 sm:px-4 lg:px-5 h-12 md:h-15 lg:h-16 flex items-center justify-between gap-1 sm:gap-2 lg:gap-3">
          <div className="flex items-center shrink-0 min-w-0">
            <button
              onClick={() => {
                setNavTab('home');
                window.scrollTo({ top: 0, behavior: 'instant' });
              }}
              className="flex items-center gap-1 sm:gap-1.5 px-0.5 py-1 rounded-xl hover:opacity-95 hover:-translate-y-0.5 active:scale-97 transition-all duration-200 cursor-pointer shrink-0 focus:outline-none"
            >
              <span className="md:hidden inline-flex items-center gap-1">
                <BrandLogo light size="xs" compact />
                <span className="text-[12.5px] sm:text-[13.5px] font-extrabold text-white tracking-tight whitespace-nowrap">
                  {storeInfo.brandName}
                </span>
              </span>
              <span className="hidden md:inline lg:hidden"><BrandLogo light size="sm" compact /></span>
              <span className="hidden lg:inline"><BrandLogo light size="xs" /></span>
            </button>
          </div>

          <nav className="hidden md:flex flex-1 items-center justify-center gap-0.5 lg:gap-1 xl:gap-3 2xl:gap-4 px-1 min-w-0">
            {[
              { id: 'home', label: tKey(lang, 'home'), icon: Home },
              { id: 'about', label: tKey(lang, 'about'), icon: Info },
              { id: 'menu', label: tKey(lang, 'menu'), icon: UtensilsCrossed },
              { id: 'promos', label: tKey(lang, 'promotions'), icon: Gift },
              { id: 'orders', label: tKey(lang, 'myOrders'), icon: Receipt },
            ].map((t) => {
              const Icon = t.icon;
              const active = navTab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setNavTab(t.id)}
                  className={`group relative flex items-center justify-center gap-1 xl:gap-2 px-2 xl:px-3.5 2xl:px-4 py-1.5 xl:py-2 rounded-full text-[11.5px] lg:text-[12px] xl:text-[13.5px] 2xl:text-[14px] font-extrabold whitespace-nowrap shrink-0 transition-all duration-200 cursor-pointer hover:-translate-y-0.5 hover:bg-white/12 active:scale-95 ${
                    active
                      ? 'text-[#FDE68A] drop-shadow-[0_1px_8px_rgba(252,211,77,0.38)]'
                      : 'text-white/92 hover:text-[#FEF08A]'
                  }`}
                >
                  <Icon className="hidden lg:block w-3.5 h-3.5 xl:w-4 xl:h-4 shrink-0 transition-transform duration-200 group-hover:scale-110" />
                  <span>{t.label}</span>
                  <span
                    className={`pointer-events-none absolute left-2.5 right-2.5 -bottom-0.5 h-[2.5px] rounded-full bg-gradient-to-r from-[#FDE68A] via-[#FCD34D] to-[#F59E0B] transition-all duration-300 ease-out origin-center ${
                      active
                        ? 'scale-x-100 opacity-100 shadow-[0_0_10px_rgba(252,211,77,0.8)]'
                        : 'scale-x-0 opacity-0 group-hover:scale-x-100 group-hover:opacity-90'
                    }`}
                  />
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {/* Member Loyalty Dropdown — Houses Full Thành viên Card + Switcher */}
            <div ref={memberMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setShowMemberMenu((v) => !v)}
                className={`flex items-center gap-1 sm:gap-1.5 h-8 md:h-auto rounded-full px-1.5 sm:px-2.5 xl:px-3 md:py-1.5 text-[10.5px] sm:text-[11.5px] lg:text-xs font-semibold transition-all cursor-pointer border backdrop-blur-md shadow-[0_3px_10px_-3px_rgba(4,35,20,0.28)] ${
                  showMemberMenu
                    ? 'bg-white/26 border-amber-300/70 text-white'
                    : 'bg-white/15 hover:bg-white/24 border-white/28 text-white'
                }`}
              >
                <User className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-200 shrink-0" />
                <span className="whitespace-nowrap tabular-nums">
                  {activeCustomerId ? (
                    <>
                      <span>{activeCustomerId}</span>
                      <span className="hidden xl:inline"> • {formatNumber(availablePoints)} điểm</span>
                    </>
                  ) : (
                    <>
                      <span className="sm:hidden">{lang === 'en' ? 'Guest' : 'Khách'}</span>
                      <span className="hidden sm:inline">{tKey(lang, 'guestLabel')}</span>
                    </>
                  )}
                </span>
                <ChevronDown
                  className={`w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-100 transition-transform duration-200 ${
                    showMemberMenu ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {showMemberMenu && (
                <div className="bv-scale-in fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-[90px] sm:top-auto sm:mt-2.5 sm:w-[360px] max-h-[calc(100vh-110px)] overflow-y-auto bg-white rounded-3xl shadow-2xl border border-[#DFD8CA] p-3 z-50 space-y-3">
                  {/* Sleek Emerald Member Loyalty Card inside Dropdown */}
                  <div className="bv-member-card relative rounded-2xl text-white p-4 flex flex-col justify-between gap-2.5">
                    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
                      <div className="absolute -bottom-10 -right-10 w-32 h-32 rounded-full bg-amber-400/15 blur-2xl" />
                    </div>
                    <div className="relative flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-extrabold text-sm">
                        <Crown className="w-4 h-4 text-amber-300 shrink-0 drop-shadow-xs" />
                        <span className="truncate">
                          {lang === 'en' ? `${storeInfo.brandName} Member` : `Thành viên ${storeInfo.brandName}`}
                        </span>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/15 text-amber-200 text-[11px] font-bold whitespace-nowrap backdrop-blur-xs">
                        {customerDetail?.customer
                          ? `${customerDetail.customer.id} • ${tierDisplay(customerDetail.customer.tier, lang)}`
                          : tKey(lang, 'guestLabel')}
                      </span>
                    </div>

                    <div className="relative bg-white/97 text-[#1A2E22] rounded-2xl p-3 grid grid-cols-2 gap-3 shadow-inner">
                      <div className="border-r border-gray-100 pr-2 relative">
                        <div className="flex items-center gap-1 text-[11px] text-gray-500 font-medium">
                          <span>{tKey(lang, 'availablePoints')}</span>
                          <div
                            className="relative inline-flex items-center"
                            onMouseEnter={() => setPointRulesHover(true)}
                            onMouseLeave={() => setPointRulesHover(false)}
                          >
                            <button
                              type="button"
                              aria-label={lang === 'en' ? 'How to earn & use points' : 'Cách tích và sử dụng điểm'}
                              onClick={(e) => {
                                e.stopPropagation();
                                setPointRulesPinned((v) => !v);
                              }}
                              className={`w-4 h-4 rounded-full text-[11px] font-extrabold inline-flex items-center justify-center border transition-colors cursor-pointer ${
                                showPointRules
                                  ? 'bg-[#0E6B3C] border-[#0E6B3C] text-white'
                                  : 'bg-emerald-50 hover:bg-[#0E6B3C] border-emerald-300 text-[#0B5B33] hover:text-white'
                              }`}
                            >
                              ?
                            </button>

                            {showPointRules && (
                              <div className="bv-scale-in fixed sm:absolute left-5 right-5 sm:left-auto sm:-left-[86px] top-[190px] sm:top-full sm:mt-2 sm:w-[294px] rounded-2xl bg-[#0B3D24] text-white border border-emerald-400/35 shadow-[0_14px_34px_-6px_rgba(4,35,20,0.55)] p-3 z-50 text-left">
                                <div className="text-[11.5px] font-extrabold text-amber-300 mb-2 pb-1.5 border-b border-white/15 flex items-center gap-1.5">
                                  <Star className="w-3.5 h-3.5 text-amber-300 fill-amber-300 shrink-0" />
                                  <span>{lang === 'en' ? 'How to Earn & Redeem Points' : 'Cách tích & sử dụng điểm'}</span>
                                </div>
                                <ul className="space-y-1.5 text-[11.5px] leading-snug text-emerald-50/95">
                                  <li className="flex items-start gap-2">
                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-300 mt-1.5 shrink-0" />
                                    <span>
                                      <strong className="text-white">{lang === 'en' ? 'Earn:' : 'Tích điểm:'}</strong>{' '}
                                      {lang === 'en' ? '50 VND = 1 point' : '50 VNĐ = 1 điểm'}
                                    </span>
                                  </li>
                                  <li className="flex items-start gap-2">
                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-300 mt-1.5 shrink-0" />
                                    <span>
                                      <strong className="text-white">{lang === 'en' ? 'Redeem:' : 'Quy đổi:'}</strong>{' '}
                                      {lang === 'en' ? '1 point = 1 VND' : '1 điểm = 1 VNĐ'}
                                    </span>
                                  </li>
                                  <li className="flex items-start gap-2">
                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-300 mt-1.5 shrink-0" />
                                    <span>
                                      <strong className="text-white">{lang === 'en' ? 'Unlock time:' : 'Mở khóa điểm mới:'}</strong>{' '}
                                      {lang === 'en' ? 'Available 60 mins after payment' : 'Khả dụng sau 60 phút thanh toán'}
                                    </span>
                                  </li>
                                  <li className="flex items-start gap-2">
                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-300 mt-1.5 shrink-0" />
                                    <span>
                                      <strong className="text-white">{lang === 'en' ? 'Stackable:' : 'Dùng kết hợp:'}</strong>{' '}
                                      {lang === 'en' ? 'Combine Voucher + Existing Points' : 'Dùng đồng thời Voucher + Điểm cũ'}
                                    </span>
                                  </li>
                                </ul>
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="text-base font-extrabold text-[#0B5B33] flex items-center gap-1 mt-0.5 whitespace-nowrap tabular-nums">
                          <Star className="w-4 h-4 text-amber-500 fill-amber-400 shrink-0" />
                          <span>{formatNumber(availablePoints)}</span>
                        </div>
                      </div>
                      <div className="pl-1">
                        <div className="text-[11px] text-gray-500 font-medium">{tKey(lang, 'availableVouchers')}</div>
                        <div className="text-base font-extrabold text-[#0B5B33] flex items-center gap-1 mt-0.5 whitespace-nowrap">
                          <Tag className="w-4 h-4 text-red-500 shrink-0" />
                          <span>{vouchers.length} {lang === 'en' ? 'vouchers' : 'voucher'}</span>
                        </div>
                      </div>
                    </div>

                    {customerDetail?.pending_points_total > 0 && (
                      <div className="relative px-3 py-1.5 rounded-xl bg-amber-400/20 border border-amber-300/40 text-[11px] flex items-center justify-between gap-2">
                        <span>
                          {tKey(lang, 'pendingPoints')}:{' '}
                          <strong className="text-amber-300">+{formatNumber(customerDetail.pending_points_total)}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={handleFastForward60m}
                          className="px-2 py-0.5 rounded bg-amber-400 text-[#07371E] font-extrabold text-[11px] hover:bg-amber-300 whitespace-nowrap transition-transform active:scale-95 cursor-pointer"
                        >
                          {tKey(lang, 'unlockDemo')}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Quick Account Switcher + Shortcuts */}
                  <div className="space-y-2 px-0.5 text-xs">
                    <div>
                      <label className="block text-[11px] font-bold text-[#486353] mb-1">
                        {lang === 'en' ? 'Switch Member Account' : 'Chọn tài khoản thành viên'}
                      </label>
                      <select
                        value={activeCustomerId}
                        onChange={(e) => setActiveCustomerId(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-[#FBF9F5] font-bold text-[#143623] focus:outline-none focus:border-[#0E6B3C] cursor-pointer"
                      >
                        <option value="">{tKey(lang, 'guestLabel')}</option>
                        {customersList.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.id} – {c.name} ({formatNumber(c.points_available)} điểm)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setNavTab('promos');
                          setShowMemberMenu(false);
                        }}
                        className="py-1.5 px-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#0B5B33] font-bold text-[11.5px] cursor-pointer"
                      >
                        {tKey(lang, 'promotions')} ({vouchers.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setNavTab('orders');
                          setShowMemberMenu(false);
                        }}
                        className="py-1.5 px-2.5 rounded-xl bg-[#FBF9F5] hover:bg-gray-100 border border-[#E4DDD0] text-[#143623] font-bold text-[11.5px] cursor-pointer"
                      >
                        {tKey(lang, 'myOrders')}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowMemberMenu(false);
                        onOpenLogin && onOpenLogin();
                      }}
                      className="bv-btn-primary w-full py-2 px-3 rounded-xl text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <LogIn className="w-3.5 h-3.5 shrink-0" />
                      <span>{lang === 'en' ? 'Sign in / Switch Account' : `${tKey(lang, 'login')} / Đổi tài khoản`}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Round Cart Button with Top-Right Red Notification Badge (hidden when empty) */}
            {(() => {
              const cartCount = cart.reduce((s, i) => s + i.qty, 0);
              const cartBadgeText = cartCount > 99 ? '99+' : String(cartCount);
              return (
                <button
                  type="button"
                  onClick={() => setCartDrawerOpen(true)}
                  aria-label={`${tKey(lang, 'cart')} (${cartCount})`}
                  title={`${tKey(lang, 'cart')} (${cartCount})`}
                  className="relative inline-flex items-center justify-center w-8 h-8 md:w-9 md:h-9 rounded-full bg-amber-50/95 hover:bg-white border border-amber-200/80 hover:border-amber-300 text-[#0B5B33] transition-all active:scale-95 cursor-pointer shadow-[0_4px_12px_-3px_rgba(4,35,20,0.3)] shrink-0"
                >
                  <ShoppingCart className="w-3.5 h-3.5 md:w-4 md:h-4 shrink-0" />
                  {cartCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#DC2626] text-white text-[9px] font-extrabold leading-none flex items-center justify-center tabular-nums shadow-xs">
                      {cartBadgeText}
                    </span>
                  )}
                </button>
              );
            })()}
          </div>
        </div>
      </header>

      {/* FULL-BLEED EDGE-TO-EDGE HERO BANNER (Full-Width Heritage Gradient + Centered max-w-[1360px] Content) */}
      {navTab === 'home' && (
        <section className="bv-hero-mesh relative w-full overflow-hidden border-b border-[#D8E5DB] shadow-[0_10px_28px_-18px_rgba(11,91,51,0.22)]">
          <div className="pointer-events-none absolute -top-20 -right-12 w-80 h-80 rounded-full bg-amber-300/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 left-1/4 w-80 h-80 rounded-full bg-emerald-300/18 blur-3xl" />

          <div className="relative max-w-[1360px] mx-auto px-3.5 sm:px-4 lg:px-6 py-3.5 sm:py-8 flex flex-col lg:flex-row items-center justify-between gap-3.5 sm:gap-6 xl:gap-7">
            {/* Left Editorial Content (Desktop) + Visual-First Dish Showcase (Mobile < 640px) */}
            <div className="relative flex-1 min-w-0 w-full space-y-3 sm:space-y-3.5 max-w-[760px]">
              <div className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
                <span className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-0.5 sm:py-1 rounded-full bg-white/90 backdrop-blur-xs border border-emerald-200/80 text-[#0B5B33] text-[10px] sm:text-[11px] font-extrabold shadow-2xs whitespace-nowrap min-w-0">
                  <Sparkles className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-500 shrink-0" />
                  <span className="truncate">
                    {storeInfo.brandName} • {lang === 'en' ? 'Authentic 3-Region Taste' : <>Chuẩn vị <span className="hidden sm:inline">truyền thống </span>3 miền</>}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-emerald-600/10 border border-emerald-500/20 text-[#0B5B33] text-[10px] sm:text-[11px] font-bold whitespace-nowrap shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 bv-live-dot shrink-0" />
                  <span>
                    <span className="hidden sm:inline">{lang === 'en' ? 'Open daily • ' : 'Đang mở cửa • '}</span>
                    <span className="sm:hidden">{lang === 'en' ? 'Open ' : 'Mở cửa '}</span>
                    {storeInfo.shortHours.replace(/\s*–\s*/g, '–')}
                  </span>
                </span>
              </div>

              <div className="space-y-1.5">
                <h1 className="text-[20px] sm:text-3xl xl:text-[35px] font-extrabold text-[#0B4627] leading-tight tracking-tight text-balance">
                  {tKey(lang, 'heroTitle')}
                </h1>
                {/* Long editorial intro stays on tablet/desktop; hidden on mobile to keep screen visual-first */}
                <p className="hidden sm:block text-[13.5px] text-[#354E40] leading-relaxed max-w-2xl">
                  {lang === 'en'
                    ? 'Traditional recipes, fresh morning ingredients, and rich 12-hour slow-simmered broths—bringing the warmth of a Vietnamese family meal whether you dine in, take away, or order delivery.'
                    : 'Hương vị truyền thống Bắc – Trung – Nam hòa quyện cùng nguyên liệu tươi chọn lọc mỗi sáng và nước dùng ninh xương chậm 12 giờ đậm đà – mang đến bữa ăn ấm cúng, tròn vị như cơm nhà dù dùng tại quán, mang đi hay giao tận nơi.'}
                </p>
              </div>

              {/* Visual-First Mobile Hero Dish Banner (< 640px) — Big appetizing real food photo instead of walls of text */}
              {currentHeroDish && (
                <div className="sm:hidden space-y-2">
                  <div className="relative h-48 w-full rounded-2xl overflow-hidden shadow-[0_14px_30px_-10px_rgba(11,91,51,0.38)] ring-2 ring-white/90 bg-[#0B3B22]">
                    {heroSlides.map((dish, idx) => {
                      const isActive = idx === heroDishIdx % heroSlides.length;
                      return (
                        <img
                          key={dish.id}
                          src={dish.image_url}
                          alt={dishDisplayName(dish, lang)}
                          onClick={() => currentHeroDish?.price && setSelectedDishModal(currentHeroDish)}
                          className={`absolute inset-0 w-full h-full object-cover transition-all duration-700 cursor-pointer ${
                            isActive ? 'opacity-100 scale-100 z-10' : 'opacity-0 scale-105 z-0 pointer-events-none'
                          }`}
                        />
                      );
                    })}
                    <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-black/75 via-black/20 to-black/15" />

                    {/* Top corner badges */}
                    <div className="absolute top-2.5 left-2.5 right-2.5 z-20 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/92 backdrop-blur-xs text-[#0B5B33] text-[10.5px] font-extrabold shadow-xs">
                        <Crown className="w-3 h-3 text-amber-500" />
                        {lang === 'en' ? 'Suggested' : 'Gợi ý'}
                      </span>
                      {currentHeroDish.region && (
                        <span className="px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-xs text-white text-[10.5px] font-bold">
                          {regionDisplay(currentHeroDish.region, lang)}
                        </span>
                      )}
                    </div>

                    {/* Bottom dish title, price & quick order CTA over image */}
                    <div className="absolute bottom-2.5 left-3 right-2.5 z-20 flex items-end justify-between gap-2">
                      <div
                        onClick={() => currentHeroDish?.price && setSelectedDishModal(currentHeroDish)}
                        className="min-w-0 cursor-pointer"
                      >
                        <div className="text-base font-extrabold text-white drop-shadow-xs truncate">
                          {dishDisplayName(currentHeroDish, lang)}
                        </div>
                        <div className="text-sm font-extrabold text-[#FDE68A] tabular-nums drop-shadow-xs">
                          {formatVND(currentHeroDish.price)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => addToCart(currentHeroDish.id)}
                        className="px-3.5 py-1.5 rounded-full bg-[#10B981] hover:bg-[#059669] text-[#042314] text-xs font-extrabold whitespace-nowrap shrink-0 shadow-md active:scale-95 cursor-pointer"
                      >
                        + {lang === 'en' ? 'Order' : 'Đặt ngay'}
                      </button>
                    </div>
                  </div>

                  {heroSlides.length > 1 && (
                    <div className="flex items-center justify-center gap-1.5">
                      {heroSlides.map((dish, idx) => {
                        const active = idx === heroDishIdx % heroSlides.length;
                        return (
                          <button
                            key={dish.id}
                            type="button"
                            aria-label={dishDisplayName(dish, lang)}
                            onClick={() => setHeroDishIdx(idx)}
                            className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                              active ? 'w-5 bg-[#0E6B3C]' : 'w-1.5 bg-[#0E6B3C]/25'
                            }`}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* 3 Spacious Culinary Craftsmanship Highlights (Tablet/Desktop only — hidden on mobile for less text) */}
              <div className="hidden sm:grid grid-cols-3 gap-2.5 pt-0.5">
                {[
                  {
                    icon: UtensilsCrossed,
                    title: lang === 'en' ? '30+ Signature Dishes' : '30+ Món Đặc Sắc',
                    sub: lang === 'en' ? 'North • Central • South' : 'Tinh hoa Bắc – Trung – Nam',
                    accent: 'text-[#0E6B3C] bg-emerald-50 border-emerald-200/70',
                  },
                  {
                    icon: Flame,
                    title: lang === 'en' ? '12h Slow Broth' : 'Ninh Xương 12 Giờ',
                    sub: lang === 'en' ? 'Rich natural sweetness' : 'Nước dùng ngọt thanh tự nhiên',
                    accent: 'text-amber-700 bg-amber-50 border-amber-200/70',
                  },
                  {
                    icon: Leaf,
                    title: lang === 'en' ? 'Fresh Every Morning' : 'Tươi Ngon Mỗi Sáng',
                    sub: lang === 'en' ? 'Carefully curated greens' : 'Nguyên liệu sạch tuyển chọn',
                    accent: 'text-teal-700 bg-teal-50 border-teal-200/70',
                  },
                ].map((pillar) => {
                  const PIcon = pillar.icon;
                  return (
                    <div
                      key={pillar.title}
                      className="flex items-center gap-2.5 px-3 py-2.5 rounded-2xl bg-white/80 backdrop-blur-xs border border-white/95 shadow-[0_2px_12px_-4px_rgba(11,91,51,0.12)]"
                    >
                      <div className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${pillar.accent}`}>
                        <PIcon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 leading-snug">
                        <div className="text-[11.5px] font-extrabold text-[#0F3D24] whitespace-nowrap">{pillar.title}</div>
                        <div className="text-[10.5px] text-[#536B5E] mt-0.5">{pillar.sub}</div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* CTAs + Live Address — Balanced 2-row grid on mobile (7/5 split prevents truncation at 360px!) */}
              <div className="grid grid-cols-12 sm:flex sm:flex-wrap items-center gap-2 sm:gap-2.5 pt-0.5 sm:pt-1">
                <button
                  onClick={() => document.getElementById('bepviet-menu-section')?.scrollIntoView({ behavior: 'smooth' })}
                  className="col-span-12 sm:w-auto bv-btn-primary px-5 py-2.5 rounded-full text-white text-xs font-bold whitespace-nowrap flex items-center justify-center cursor-pointer"
                >
                  {tKey(lang, 'viewMenuBtn')} →
                </button>
                <button
                  onClick={() => setShowCallModal(true)}
                  className="col-span-7 sm:w-auto px-2.5 sm:px-4 py-2.5 rounded-full bg-white/92 hover:bg-white text-[#0B5B33] border border-emerald-200 hover:border-emerald-400 text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shadow-2xs hover:shadow-sm transition-all active:scale-95 cursor-pointer"
                >
                  <BellRing className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>{tKey(lang, 'callStaffTableBtn')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowFeedbackModal(true)}
                  className="col-span-5 sm:w-auto px-2.5 sm:px-4 py-2.5 rounded-full bg-white/92 hover:bg-emerald-50 text-[#0B5B33] border border-emerald-200 hover:border-emerald-400 text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shadow-2xs hover:shadow-sm transition-all active:scale-95 cursor-pointer"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5 text-[#0E6B3C] shrink-0" />
                  <span>{lang === 'en' ? 'Send Feedback' : 'Góp ý kiến'}</span>
                </button>
                <span className="hidden xl:inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#3C5849] ml-1">
                  <MapPin className="w-3.5 h-3.5 text-[#0E6B3C] shrink-0" />
                  <span>{storeInfo.address}</span>
                </span>
              </div>
            </div>

            {/* Center-Stage Enlarged Rotating Dish Platter + Right Synced Chef Spotlight */}
            <div
              className="relative hidden sm:flex items-center justify-center gap-5 xl:gap-7 shrink-0 select-none"
              onMouseEnter={() => setHeroPaused(true)}
              onMouseLeave={() => setHeroPaused(false)}
            >
              {/* Enlarged Centerpiece Rotating Platter */}
              <div className="flex flex-col items-center">
                <button
                  type="button"
                  onClick={() => currentHeroDish?.price && setSelectedDishModal(currentHeroDish)}
                  title={dishDisplayName(currentHeroDish, lang)}
                  className="relative bv-float group cursor-pointer focus:outline-none"
                >
                  <div className="relative w-52 h-52 xl:w-[236px] xl:h-[236px] 2xl:w-[248px] 2xl:h-[248px] rounded-full p-2 shadow-[0_22px_46px_-10px_rgba(11,91,51,0.38)] ring-4 ring-white/65 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 group-hover:shadow-[0_28px_58px_-10px_rgba(11,91,51,0.48)] group-hover:ring-white/90 will-change-transform">
                    {/* Rotating Luminous Golden-Emerald Halo */}
                    <div className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-tr from-amber-300/95 via-white/95 to-emerald-400/85 bv-spin-slow" />
                    {/* Animated Crossfade + Platter-Rotate Dish Showcase */}
                    <div className="relative w-full h-full rounded-full overflow-hidden bg-white shadow-inner">
                      {heroSlides.map((dish, idx) => {
                        const isActive = idx === heroDishIdx % heroSlides.length;
                        return (
                          <img
                            key={dish.id}
                            src={dish.image_url}
                            alt={dishDisplayName(dish, lang)}
                            className={`absolute inset-0 w-full h-full object-cover rounded-full transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                              isActive
                                ? 'opacity-100 scale-100 group-hover:scale-108 rotate-0 z-10'
                                : 'opacity-0 scale-115 -rotate-12 z-0 pointer-events-none'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* Floating Dish Caption Pill */}
                  <div
                    key={currentHeroDish?.id}
                    className="bv-animate-in absolute -bottom-2.5 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1 rounded-full bg-white/95 backdrop-blur-md border border-emerald-200/90 shadow-md text-xs font-extrabold text-[#0B5B33] whitespace-nowrap max-w-[210px] truncate group-hover:bg-[#0B5B33] group-hover:text-white group-hover:border-[#0B5B33] group-hover:scale-105 transition-all duration-300"
                  >
                    {dishDisplayName(currentHeroDish, lang)}
                  </div>
                </button>

                {/* Subtle Progress Indicator Dots */}
                {heroSlides.length > 1 && (
                  <div className="mt-4.5 flex items-center gap-1.5">
                    {heroSlides.map((dish, idx) => {
                      const active = idx === heroDishIdx % heroSlides.length;
                      return (
                        <button
                          key={dish.id}
                          type="button"
                          aria-label={dishDisplayName(dish, lang)}
                          onClick={() => setHeroDishIdx(idx)}
                          className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                            active
                              ? 'w-5 bg-[#0E6B3C] shadow-2xs'
                              : 'w-1.5 bg-[#0E6B3C]/25 hover:bg-[#0E6B3C]/55'
                          }`}
                        />
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right Synced Live Dish Story Card (Desktop xl+) */}
              {currentHeroDish && (
                <div
                  key={`card-${currentHeroDish.id}`}
                  className="hidden xl:flex flex-col justify-between w-[236px] rounded-2xl bg-white/90 backdrop-blur-md border border-white/95 shadow-[0_14px_32px_-10px_rgba(11,91,51,0.22)] p-4 space-y-2.5 bv-animate-in"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200/80 text-amber-800 text-[11px] font-extrabold">
                      <Crown className="w-3 h-3 text-amber-500" />
                      {lang === 'en' ? 'Chef Pick' : 'Gợi ý bếp trưởng'}
                    </span>
                    {currentHeroDish.region && (
                      <span className="text-[10.5px] font-bold text-[#4D6A5A]">
                        {regionDisplay(currentHeroDish.region, lang)}
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="text-sm font-extrabold text-[#0B4627] truncate">
                      {dishDisplayName(currentHeroDish, lang)}
                    </div>
                    <p className="text-[11.5px] text-[#52685B] line-clamp-3 mt-1 leading-relaxed">
                      {dishDisplayDesc(currentHeroDish, lang)}
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-emerald-100/80">
                    <span className="text-[15px] font-extrabold text-[#0B5B33] tabular-nums whitespace-nowrap">
                      {formatVND(currentHeroDish.price)}
                    </span>
                    <button
                      type="button"
                      onClick={() => addToCart(currentHeroDish.id)}
                      className="px-3 py-1.5 rounded-xl bg-[#0E6B3C] hover:bg-[#094D2B] text-white text-[11px] font-extrabold transition-all active:scale-95 cursor-pointer shadow-xs"
                    >
                      + {lang === 'en' ? 'Order' : 'Đặt ngay'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Spacious Full-Width Storefront Canvas (Cart opens as smooth slide-over Drawer!) */}
      <main className="max-w-[1360px] w-full mx-auto px-3.5 sm:px-4 lg:px-6 py-4 sm:py-5 flex-1">
        <div key={navTab} className="space-y-5 min-w-0 bv-animate-in">
          {lastPlacedOrder && (
            <div className="bv-scale-in bg-emerald-50/95 border border-emerald-300 rounded-2xl p-4 space-y-3 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-[#0E6B3C] text-white flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div className="text-xs">
                    <div className="text-sm font-extrabold text-[#0B5B33]">
                      {lang === 'en'
                        ? `Order #${lastPlacedOrder.id} sent to Waitstaff!`
                        : `Đơn hàng #${lastPlacedOrder.id} đã được gửi tới Nhân viên!`}
                    </div>
                    <div className="text-[#3C5A47]">
                      Trạng thái: <strong>{lastPlacedOrder.order_status}</strong> •{' '}
                      <strong className="whitespace-nowrap">{formatVND(lastPlacedOrder.payable_amount)}</strong>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setNavTab('orders')}
                    className="px-3 py-1.5 rounded-xl bg-white border border-emerald-300 text-[#0B5B33] text-xs font-bold whitespace-nowrap hover:bg-emerald-50 cursor-pointer"
                  >
                    {tKey(lang, 'myOrders')}
                  </button>
                  <button
                    onClick={() => onQuickSwitchRole('Nhanvien', '123')}
                    className="bv-btn-primary px-3 py-1.5 rounded-xl text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                  >
                    Qua Nhân viên POS →
                  </button>
                  <button onClick={() => setLastPlacedOrder(null)} className="p-1 text-gray-500 hover:text-gray-800 cursor-pointer">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="bg-white/90 rounded-xl px-4 py-2.5 border border-emerald-200/80">
                <OrderProgressTimeline order={lastPlacedOrder} lang={lang} />
              </div>
            </div>
          )}

          {/* ABOUT TAB */}
          {navTab === 'about' && (
            <div className="bv-card rounded-3xl p-4 sm:p-6 space-y-5">
              <div className="grid md:grid-cols-12 gap-5 sm:gap-6 items-center">
                <div className="md:col-span-7 space-y-3">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-[#0E6B3C] text-xs font-bold">
                    <Sparkles className="w-3.5 h-3.5" /> {storeInfo.brandName}
                  </span>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-[#113622] leading-snug">
                    {lang === 'en'
                      ? `${storeInfo.brandName} – Preserving Traditional 3-Region Vietnamese Cuisine`
                      : `${storeInfo.brandName} – Gìn giữ tinh hoa ẩm thực ba miền`}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#4B6153] leading-relaxed">
                    {lang === 'en'
                      ? `Born from the love for Vietnamese family meals, ${storeInfo.brandName} brings together 30 authentic Northern, Central, and Southern dishes, beverages, and sweet soups crafted daily from fresh traceable ingredients.`
                      : `Khởi nguồn từ tình yêu với mâm cơm gia đình Việt Nam, ${storeInfo.brandName} quy tụ 30 món ăn, thức uống và chè tráng miệng đặc sắc từ Bắc – Trung – Nam. Mỗi khẩu phần được chuẩn hóa định lượng nguyên liệu tươi sạch từ 5 nhà cung cấp uy tín.`}
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3 pt-1">
                    <div className="p-3 rounded-2xl bg-[#F6FBF8] border border-emerald-100">
                      <div className="text-base sm:text-lg font-extrabold text-[#0B5B33]">30 {lang === 'en' ? 'Dishes' : 'Món'}</div>
                      <div className="text-xs text-gray-600">{lang === 'en' ? 'North • Central • South' : 'Chuẩn vị Bắc–Trung–Nam'}</div>
                    </div>
                    <div className="p-3 rounded-2xl bg-[#FFF9ED] border border-amber-100">
                      <div className="text-base sm:text-lg font-extrabold text-amber-700">{tables.length} {lang === 'en' ? 'Tables' : 'Bàn ăn'}</div>
                      <div className="text-xs text-gray-600">{lang === 'en' ? 'Indoor & Garden' : 'Trong nhà & Ngoài trời'}</div>
                    </div>
                    <div className="col-span-2 sm:col-span-1 p-3 rounded-2xl bg-[#F4F7FF] border border-blue-100 flex sm:block items-center justify-between gap-2">
                      <div className="text-base sm:text-lg font-extrabold text-blue-800 whitespace-nowrap" title={storeInfo.hours}>{storeInfo.shortHours}</div>
                      <div className="text-xs text-gray-600">{lang === 'en' ? 'Open Every Day' : 'Phục vụ mỗi ngày'}</div>
                    </div>
                  </div>
                </div>
                <div className="md:col-span-5 grid grid-cols-2 gap-2.5 sm:gap-3">
                  <img src="/images/dishes/MC01.png" alt="Phở bò tái" className="rounded-2xl h-32 sm:h-36 w-full object-cover shadow-sm hover:scale-[1.03] transition-transform duration-300" />
                  <img src="/images/dishes/MC04.png" alt="Bún chả Hà Nội" className="rounded-2xl h-32 sm:h-36 w-full object-cover shadow-sm sm:mt-3 hover:scale-[1.03] transition-transform duration-300" />
                  <img src="/images/dishes/MC03.png" alt="Cơm tấm" className="rounded-2xl h-32 sm:h-36 w-full object-cover shadow-sm sm:-mt-3 hover:scale-[1.03] transition-transform duration-300" />
                  <img src="/images/dishes/MP01.png" alt="Gỏi cuốn" className="rounded-2xl h-32 sm:h-36 w-full object-cover shadow-sm hover:scale-[1.03] transition-transform duration-300" />
                </div>
              </div>
            </div>
          )}

          {/* MY ORDERS & LOYALTY TAB */}
          {navTab === 'orders' && (
            <div className="bv-card rounded-3xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-extrabold text-[#123524]">
                    {lang === 'en' ? 'My Orders & Loyalty Point Ledger' : 'Đơn hàng & Lịch sử tích điểm thành viên'}
                  </h2>
                  <p className="text-xs text-gray-500">{tKey(lang, 'pointRuleHint')}</p>
                </div>
                {customerDetail?.pending_points?.length > 0 && (
                  <button
                    onClick={handleFastForward60m}
                    className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    {lang === 'en' ? 'Unlock +60m Points' : 'Mở khóa điểm (+60 phút)'}
                  </button>
                )}
              </div>

              {!activeCustomerId ? (
                <div className="p-8 text-center bg-[#FBF8F3] rounded-2xl border border-dashed border-[#D8D1C2]">
                  <p className="text-sm font-semibold text-gray-700">
                    {lang === 'en' ? 'You are browsing as a Walk-in Guest.' : 'Bạn đang xem với tư cách Khách vãng lai.'}
                  </p>
                  <button
                    onClick={() => setActiveCustomerId('KH001')}
                    className="mt-3 px-4 py-2 rounded-xl bg-[#0B5B33] text-white text-xs font-bold cursor-pointer"
                  >
                    {lang === 'en' ? 'Sign in quickly as Member KH001' : 'Đăng nhập nhanh Thành viên KH001'}
                  </button>
                </div>
              ) : (
                <div className="grid md:grid-cols-2 gap-5">
                  <div className="space-y-2.5">
                    <h3 className="text-sm font-bold text-[#0B5B33] flex items-center gap-1.5">
                      <Clock className="w-4 h-4" /> {tKey(lang, 'pointsHistory')}
                    </h3>
                    {customerDetail?.pending_points?.map((p) => (
                      <div key={p.id} className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs flex items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-amber-900">+{formatNumber(p.points_earned)} điểm (#{p.order_id})</div>
                          <div className="text-[11px] text-amber-700">Mở khóa: {p.available_at}</div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-amber-200 text-amber-950 font-bold text-[11px] whitespace-nowrap">
                          Còn {Math.ceil((p.seconds_remaining || 0) / 60)}p
                        </span>
                      </div>
                    ))}
                    <div className="max-h-80 overflow-y-auto divide-y divide-gray-100 border border-gray-100 rounded-2xl">
                      {(customerDetail?.loyalty_history || []).map((h) => (
                        <div key={h.id} className="p-3 text-xs flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-gray-800">{h.tx_type} {h.order_id ? `• #${h.order_id}` : ''}</div>
                            <div className="text-[11px] text-gray-500 truncate">{h.note}</div>
                          </div>
                          <div className="text-right shrink-0 whitespace-nowrap">
                            <div className={`font-extrabold ${h.points_delta >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                              {h.points_delta >= 0 ? `+${formatNumber(h.points_delta)}` : formatNumber(h.points_delta)} đ
                            </div>
                            <div className="text-[11px] text-gray-400">Dư: {formatNumber(h.balance_after)}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#0B5B33] flex items-center gap-1.5">
                        <Receipt className="w-4 h-4" />
                        <span>{tKey(lang, 'myOrders')} ({customerDetail?.customer?.id})</span>
                      </h3>
                      <div className="inline-flex items-center p-0.5 rounded-full bg-[#F2F6F3] border border-emerald-200/80 text-[11px] font-bold">
                        <button
                          type="button"
                          onClick={() => setOrdersViewMode('orders')}
                          className={`px-2.5 py-1 rounded-full transition-all cursor-pointer ${
                            ordersViewMode === 'orders'
                              ? 'bg-[#0E6B3C] text-white shadow-2xs'
                              : 'text-[#3D594A] hover:text-[#0B5B33]'
                          }`}
                        >
                          {lang === 'en' ? 'Newest Orders' : 'Đơn mới nhất'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setOrdersViewMode('dishes')}
                          className={`px-2.5 py-1 rounded-full transition-all cursor-pointer ${
                            ordersViewMode === 'dishes'
                              ? 'bg-[#0E6B3C] text-white shadow-2xs'
                              : 'text-[#3D594A] hover:text-[#0B5B33]'
                          }`}
                        >
                          {lang === 'en' ? 'Recent Dishes' : 'Món mới đặt nhất'}
                        </button>
                      </div>
                    </div>

                    {ordersViewMode === 'dishes' ? (
                      <div className="max-h-[480px] overflow-y-auto space-y-2 pr-0.5">
                        {recentOrderedDishesFlat.map((row, idx) => (
                          <div
                            key={row.key}
                            className="p-2.5 rounded-2xl border border-[#E6E0D3] bg-[#FBF8F3]/75 hover:bg-white transition-colors flex items-center gap-3 text-xs"
                          >
                            {row.imageUrl ? (
                              <img
                                src={row.imageUrl}
                                alt={row.dishName}
                                onClick={() => row.dish && setSelectedDishModal(row.dish)}
                                className="w-12 h-12 rounded-xl object-cover shrink-0 cursor-pointer"
                              />
                            ) : (
                              <div className="w-12 h-12 rounded-xl bg-emerald-50 flex items-center justify-center text-[#0E6B3C] shrink-0">
                                <UtensilsCrossed className="w-4 h-4" />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-extrabold text-[#123524] truncate">
                                  {row.dishName} ×{row.qty}
                                </span>
                                {idx === 0 && (
                                  <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-extrabold">
                                    {lang === 'en' ? 'Latest' : 'Mới nhất'}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-gray-500 mt-0.5">
                                {row.createdAt} • #{row.orderId} {row.tableId ? `(${row.tableId})` : ''}
                              </div>
                            </div>
                            <div className="text-right shrink-0 space-y-1">
                              <div className="font-extrabold text-[#0B5B33] tabular-nums whitespace-nowrap">
                                {formatVND(row.price * row.qty)}
                              </div>
                              {row.dish && row.dish.status === 'Đang bán' && (
                                <button
                                  type="button"
                                  onClick={() => addToCart(row.dishId)}
                                  className="px-2 py-0.5 rounded-lg bg-emerald-50 hover:bg-[#0B5B33] text-[#0B5B33] hover:text-white border border-emerald-200 text-[10.5px] font-extrabold inline-flex items-center gap-1 transition-colors cursor-pointer"
                                >
                                  <RotateCcw className="w-2.5 h-2.5" />
                                  <span>{lang === 'en' ? 'Buy Again' : 'Mua lại'}</span>
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="max-h-[480px] overflow-y-auto space-y-3 pr-0.5">
                        {sortedCustomerOrders.map((o, idx) => (
                          <div key={o.id} className="p-3.5 rounded-2xl border border-[#E6E0D3] bg-[#FBF8F3]/75 hover:bg-white transition-colors text-xs space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                <span className="font-extrabold text-[#0B5B33]">#{o.id}</span>
                                {idx === 0 && (
                                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-extrabold">
                                    {lang === 'en' ? 'Newest' : 'Mới nhất'}
                                  </span>
                                )}
                              </div>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${
                                  o.order_status === 'Đã hủy'
                                    ? 'bg-red-100 text-red-700'
                                    : o.order_status === 'Hoàn thành'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {o.order_status}
                              </span>
                            </div>
                            <div className="text-[11px] text-gray-500">
                              {o.created_at} • {o.channel} {o.table_id ? `(${o.table_id})` : ''}
                            </div>
                            <div className="text-gray-700 font-medium">
                              {(o.items || []).map((it) => `${it.menu_item_name} x${it.qty}`).join(', ')}
                            </div>
                            <div className="bg-white/90 rounded-xl px-3 py-2 border border-[#ECE6D9]">
                              <OrderProgressTimeline order={o} lang={lang} />
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[11px] text-gray-500">
                              <span>
                                {lang === 'en' ? 'Subtotal' : 'Tạm tính'}: <strong className="text-gray-700 tabular-nums">{formatVND(o.subtotal)}</strong>
                              </span>
                              <span className="tabular-nums">
                                VAT ({o.vat_rate ?? storeInfo.vatRate}%): <strong className="text-gray-700">+{formatVND(o.vat_amount || 0)}</strong>
                                {' • '}
                                DV ({o.service_fee_rate ?? storeInfo.serviceFeeRate}%): <strong className="text-gray-700">+{formatVND(o.service_fee_amount || 0)}</strong>
                              </span>
                            </div>
                            <div className="flex items-center justify-between pt-1 border-t border-gray-200/70 font-bold gap-2">
                              <span>{o.payment_status}</span>
                              <div className="flex items-center gap-1.5 flex-wrap justify-end">
                                {o.order_status !== 'Đã hủy' && (o.items || []).length > 0 && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const orderDishes = (o.items || [])
                                          .map((it) => menuById[it.menu_item_id])
                                          .filter(Boolean);
                                        if (orderDishes.length > 0) {
                                          openDishReviewModal(orderDishes[0], orderDishes);
                                        }
                                      }}
                                      className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-400 text-amber-800 hover:text-[#113522] border border-amber-200 text-[11px] font-extrabold inline-flex items-center gap-1 transition-colors cursor-pointer"
                                    >
                                      <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                                      <span>{lang === 'en' ? 'Rate' : 'Đánh giá'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => reorderOrderItems(o)}
                                      className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-[#0B5B33] text-[#0B5B33] hover:text-white border border-emerald-200 text-[11px] font-extrabold inline-flex items-center gap-1 transition-colors cursor-pointer"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                      <span>{lang === 'en' ? 'Reorder' : 'Mua lại'}</span>
                                    </button>
                                  </>
                                )}
                                <span className="text-[#0B5B33] text-sm whitespace-nowrap tabular-nums">{formatVND(o.payable_amount)}</span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* PROMOTIONS TAB */}
          {navTab === 'promos' && (
            <div className="bv-card rounded-3xl p-6 space-y-4">
              <h2 className="text-lg font-extrabold text-[#123524]">{tKey(lang, 'memberPromos')} – {tKey(lang, 'brandFull')}</h2>
              <p className="text-xs text-gray-600">{tKey(lang, 'pointRuleHint')}</p>
              <div className="grid sm:grid-cols-2 gap-4">
                {vouchers.map((v) => (
                  <div key={v.id} className="bv-card-hover p-4 rounded-2xl bg-gradient-to-br from-[#F2FBF6] to-white border border-emerald-200 flex items-center justify-between gap-3">
                    <div>
                      <span className="px-2.5 py-0.5 rounded-md bg-[#0E6B3C] text-white font-mono text-xs font-extrabold">{v.code}</span>
                      <div className="font-extrabold text-base text-[#123524] mt-1.5 whitespace-nowrap">
                        {lang === 'en' ? 'Save' : 'Giảm'} {formatVND(v.discount_value)}
                      </div>
                      <div className="text-xs text-gray-500">
                        {lang === 'en' ? 'Min order:' : 'Đơn tối thiểu:'} {formatVND(v.min_order_value)}
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setSelectedVoucher(v.code);
                        setCartDrawerOpen(true);
                        showToast(`Đã chọn mã ${v.code}`);
                      }}
                      className="bv-btn-primary px-3.5 py-2 rounded-xl text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                    >
                      {tKey(lang, 'useNow')}
                    </button>
                  </div>
                ))}
              </div>

              {promoCombos.length > 0 && (
                <div className="pt-4 border-t border-[#EAE4D7] space-y-3">
                  <h3 className="text-base font-extrabold text-[#123524] flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-500" />
                    <span>{lang === 'en' ? 'Promotional Meal Combos' : 'Combo Khuyến Mãi Tiết Kiệm'}</span>
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
                    {promoCombos.map((combo) => (
                      <div key={combo.id} className="bv-card bv-card-hover rounded-2xl p-3.5 flex flex-col justify-between gap-2.5 border border-emerald-200/80 bg-gradient-to-b from-[#F7FCF9] to-white">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className={`px-2 py-0.5 rounded-full bg-gradient-to-r ${combo.accent} text-white text-[11px] font-extrabold`}>
                              {combo.badge}
                            </span>
                            {combo.discount > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-600 text-[11px] font-extrabold whitespace-nowrap">
                                -{formatVND(combo.discount)}
                              </span>
                            )}
                          </div>
                          <div className="font-extrabold text-sm text-[#123524]">{combo.title}</div>
                          <div className="text-[11px] text-[#556B5E] space-y-0.5">
                            {combo.resolvedItems.map((it) => (
                              <div key={it.id} className="truncate">
                                • {dishDisplayName(it.dish, lang)} {it.qty > 1 ? `×${it.qty}` : ''}
                              </div>
                            ))}
                          </div>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-emerald-100">
                          <div>
                            {combo.discount > 0 && (
                              <div className="text-[10.5px] text-gray-400 line-through tabular-nums">{formatVND(combo.originalTotal)}</div>
                            )}
                            <div className="text-sm font-extrabold text-[#0B5B33] tabular-nums">{formatVND(combo.promoTotal)}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => addComboToCart(combo)}
                            className="bv-btn-primary px-3 py-1.5 rounded-xl text-white text-[11px] font-extrabold cursor-pointer"
                          >
                            + {lang === 'en' ? 'Add Combo' : 'Chọn Combo'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* HOME OR MENU */}
          {(navTab === 'home' || navTab === 'menu') && (
            <>
              {navTab === 'home' && (
                <>
                  {/* 4-COLUMN INTERACTIVE 3-REGION CULINARY DISCOVERY BAR */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {[
                      {
                        key: 'Miền Bắc',
                        mode: 'region',
                        title: lang === 'en' ? 'Northern Cuisine' : 'Ẩm Thực Miền Bắc',
                        subtitle: lang === 'en' ? 'Pho, Bun Cha, Crab Noodle...' : 'Phở bò, Bún chả, Bún riêu...',
                        img: '/images/dishes/MC01.png',
                        count: activeMenuList.filter((d) => d.region === 'Miền Bắc').length,
                        activeCls: 'ring-2 ring-[#0E6B3C] bg-emerald-50/90 border-[#0E6B3C]',
                        idleCls: 'bg-gradient-to-br from-[#F2FBF6] to-white hover:border-emerald-300',
                        badgeCls: 'bg-emerald-100 text-[#0B5B33]',
                      },
                      {
                        key: 'Miền Trung',
                        mode: 'region',
                        title: lang === 'en' ? 'Central Cuisine' : 'Ẩm Thực Miền Trung',
                        subtitle: lang === 'en' ? 'Hue Beef Noodle, Mi Quang...' : 'Bún bò Huế, Mì Quảng, Cơm hến...',
                        img: '/images/dishes/MC02.png',
                        count: activeMenuList.filter((d) => d.region === 'Miền Trung').length,
                        activeCls: 'ring-2 ring-amber-500 bg-amber-50/90 border-amber-500',
                        idleCls: 'bg-gradient-to-br from-[#FFF9EE] to-white hover:border-amber-300',
                        badgeCls: 'bg-amber-100 text-amber-800',
                      },
                      {
                        key: 'Miền Nam',
                        mode: 'region',
                        title: lang === 'en' ? 'Southern Cuisine' : 'Ẩm Thực Miền Nam',
                        subtitle: lang === 'en' ? 'Broken Rice, Banh Xeo, Rolls...' : 'Cơm tấm, Bánh xèo, Chả giò...',
                        img: '/images/dishes/MC03.png',
                        count: activeMenuList.filter((d) => d.region === 'Miền Nam').length,
                        activeCls: 'ring-2 ring-orange-500 bg-orange-50/90 border-orange-500',
                        idleCls: 'bg-gradient-to-br from-[#FFF6F0] to-white hover:border-orange-300',
                        badgeCls: 'bg-orange-100 text-orange-800',
                      },
                      {
                        key: 'VEG',
                        mode: 'category',
                        title: lang === 'en' ? 'Light & Vegetarian' : 'Thanh Mát & Chay',
                        subtitle: lang === 'en' ? 'Tofu, Greens, Sweet Soups...' : 'Đậu hũ, Rau xanh, Chè & Nước mát',
                        img: '/images/dishes/MP07.png',
                        count: activeMenuList.filter((d) => d.is_vegetarian).length,
                        activeCls: 'ring-2 ring-teal-600 bg-teal-50/90 border-teal-600',
                        idleCls: 'bg-gradient-to-br from-[#EFFCF9] to-white hover:border-teal-300',
                        badgeCls: 'bg-teal-100 text-teal-800',
                      },
                    ].map((card) => {
                      const isActive =
                        card.mode === 'region'
                          ? regionFilter === card.key && categoryFilter !== 'VEG'
                          : categoryFilter === 'VEG';
                      return (
                        <button
                          key={card.key}
                          type="button"
                          onClick={() => {
                            if (card.mode === 'region') {
                              if (isActive) {
                                setRegionFilter('ALL');
                              } else {
                                setCategoryFilter('ALL');
                                setRegionFilter(card.key);
                              }
                            } else {
                              if (isActive) {
                                setCategoryFilter('ALL');
                              } else {
                                setRegionFilter('ALL');
                                setCategoryFilter('VEG');
                              }
                            }
                            document.getElementById('bepviet-menu-section')?.scrollIntoView({ behavior: 'smooth' });
                          }}
                          className={`bv-card bv-card-hover rounded-2xl p-3 flex items-center gap-3 text-left transition-all cursor-pointer group active:scale-98 ${
                            isActive ? card.activeCls : card.idleCls
                          }`}
                        >
                          <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0 ring-1 ring-black/8 shadow-2xs">
                            <img
                              src={card.img}
                              alt={card.title}
                              className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs sm:text-[13px] font-extrabold text-[#123524] truncate">
                                {card.title}
                              </span>
                              <span className={`px-1.5 py-0.5 rounded-full text-[11px] font-extrabold whitespace-nowrap shrink-0 ${card.badgeCls}`}>
                                {card.count} {lang === 'en' ? 'items' : 'món'}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#556B5E] truncate mt-0.5">{card.subtitle}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* 3 CLEAN FEATURE WIDGETS (Zero cramped truncation!) */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                    {/* Featured Dish */}
                    {featuredPho && (
                      <div className="md:col-span-4 bv-card bv-card-hover rounded-2xl p-3.5 flex flex-col justify-between group">
                        <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#143623] mb-2">
                          <Crown className="w-4 h-4 text-amber-500" />
                          <span>{tKey(lang, 'featuredDish')}</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="w-15 h-15 rounded-xl overflow-hidden shrink-0 ring-1 ring-emerald-900/10">
                            <img src={featuredPho.image_url} alt={featuredPho.name} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="font-bold text-sm text-[#123524] truncate">{dishDisplayName(featuredPho, lang)}</div>
                            <p className="text-[11px] text-gray-500 line-clamp-1">{dishDisplayDesc(featuredPho, lang)}</p>
                            <div className="flex items-center justify-between mt-1.5">
                              <span className="font-extrabold text-sm text-[#0B5B33] whitespace-nowrap tabular-nums">{formatVND(featuredPho.price)}</span>
                              <button
                                onClick={() => addToCart(featuredPho.id)}
                                className="bv-btn-primary px-2.5 py-1 rounded-lg text-white text-[11px] font-bold cursor-pointer"
                              >
                                + {lang === 'en' ? 'Add' : 'Chọn'}
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Categories Strip — Full readable labels */}
                    <div className="md:col-span-5 bv-card rounded-2xl p-3.5">
                      <div className="text-xs font-extrabold text-[#143623] mb-2">{tKey(lang, 'categories')}</div>
                      <div className="grid grid-cols-5 gap-1.5">
                        {categoryCards.slice(1, 6).map((cat) => (
                          <button
                            key={cat.id}
                            onClick={() => setCategoryFilter(categoryFilter === cat.id ? 'ALL' : cat.id)}
                            className={`flex flex-col items-center p-1.5 rounded-xl border text-center transition-all duration-200 hover:-translate-y-0.5 active:scale-95 cursor-pointer group ${
                              categoryFilter === cat.id
                                ? 'bg-emerald-50 border-[#0E6B3C] shadow-xs ring-1 ring-emerald-500/20'
                                : 'border-gray-100 hover:bg-emerald-50/40 hover:border-emerald-200'
                            }`}
                          >
                            <img src={cat.img} alt={cat.label} className="w-10 h-10 rounded-lg object-cover group-hover:scale-105 transition-transform duration-300" />
                            <span className="text-[10.5px] font-bold text-[#1B3426] mt-1 leading-tight">{cat.short}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Vouchers Quick Apply */}
                    <div className="md:col-span-3 bv-card rounded-2xl p-3 sm:p-3.5 flex flex-col justify-between">
                      <div className="flex items-center justify-between text-xs font-extrabold text-[#143623] mb-2 md:mb-1.5">
                        <span className="flex items-center gap-1">
                          <Gift className="w-3.5 h-3.5 text-red-500 shrink-0" /> {tKey(lang, 'memberPromos')}
                        </span>
                        <button onClick={() => setNavTab('promos')} className="text-[11px] text-[#0E6B3C] hover:underline whitespace-nowrap cursor-pointer">
                          {tKey(lang, 'seeAll')}
                        </button>
                      </div>
                      <div className="grid grid-cols-2 md:grid-cols-1 gap-2 md:gap-1.5">
                        {vouchers.slice(0, 2).map((v) => (
                          <button
                            key={v.id}
                            onClick={() => {
                              setSelectedVoucher(v.code);
                              setCartDrawerOpen(true);
                              showToast(`Đã chọn mã ${v.code}`);
                            }}
                            className={`w-full flex items-center justify-between gap-1 px-2.5 py-1.5 rounded-xl border text-left text-xs transition-all duration-200 hover:-translate-y-0.5 active:scale-98 cursor-pointer min-w-0 ${
                              selectedVoucher === v.code
                                ? 'bg-emerald-50 border-emerald-400 shadow-2xs'
                                : 'bg-[#FFF9F2] border-amber-200/70 hover:border-amber-400 hover:shadow-2xs'
                            }`}
                          >
                            <span className="truncate min-w-0">
                              <strong className="text-[#0B5B33]">{v.code}</strong>{' '}
                              <span className="text-[10.5px] sm:text-[11px] text-gray-600">(-{v.discount_value / 1000}k)</span>
                            </span>
                            <span className="px-1.5 py-0.5 rounded-md bg-amber-100/80 md:bg-transparent md:p-0 text-[10px] md:text-[10.5px] font-extrabold text-amber-800 whitespace-nowrap shrink-0">
                              {tKey(lang, 'useNow')}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* 1. LỊCH SỬ MUA LẠI MÓN CŨ (Personalized Buy-Again Strip from Live Customer Orders) */}
                  <section className="bv-card rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 bg-gradient-to-r from-[#F3FBF6] via-white to-[#FFFDF7] border border-emerald-200/80 space-y-2.5 sm:space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-emerald-100 text-[#0B5B33] flex items-center justify-center shrink-0">
                          <History className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <h2 className="text-[13.5px] sm:text-base font-extrabold text-[#123524] flex flex-wrap items-center gap-1.5 sm:gap-2 leading-tight">
                            <span className="whitespace-nowrap">
                              {lang === 'en' ? 'Buy Again' : (
                                <>
                                  <span className="sm:hidden">Mua lại món cũ</span>
                                  <span className="hidden sm:inline">Lịch sử mua lại món cũ</span>
                                </>
                              )}
                            </span>
                            {customerDetail?.customer && (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-[#0B5B33] text-[10.5px] font-bold whitespace-nowrap max-w-full truncate">
                                {customerDetail.customer.id}
                                <span className="hidden sm:inline"> • {customerDetail.customer.name}</span>
                              </span>
                            )}
                          </h2>
                          <p className="text-[11px] text-[#556B5E] truncate mt-0.5">
                            {activeCustomerId
                              ? lang === 'en'
                                ? `Quickly reorder from ${pastPurchaseData.totalPastOrders} past orders`
                                : (
                                  <>
                                    <span className="sm:hidden">Đặt nhanh từ {pastPurchaseData.totalPastOrders} đơn trước đây</span>
                                    <span className="hidden sm:inline">Đặt lại nhanh các món bạn đã từng thưởng thức trong {pastPurchaseData.totalPastOrders} đơn trước đây</span>
                                  </>
                                )
                              : lang === 'en'
                              ? 'Select a member account to reorder past dishes'
                              : 'Chọn thành viên để mua lại nhanh các món từng đặt'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                        {pastPurchaseData.latestOrder ? (
                          <button
                            type="button"
                            onClick={reorderLastOrder}
                            className="flex-1 sm:flex-none bv-btn-primary px-2.5 sm:px-3.5 py-1.5 rounded-xl sm:rounded-full text-white text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer min-w-0"
                          >
                            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">
                              {lang === 'en'
                                ? `Reorder #${pastPurchaseData.latestOrder.id}`
                                : (
                                  <>
                                    <span className="sm:hidden">Mua lại #{pastPurchaseData.latestOrder.id}</span>
                                    <span className="hidden sm:inline">Mua lại đơn #{pastPurchaseData.latestOrder.id}</span>
                                  </>
                                )}
                            </span>
                          </button>
                        ) : !activeCustomerId ? (
                          <button
                            type="button"
                            onClick={() => setActiveCustomerId('KH001')}
                            className="flex-1 sm:flex-none bv-btn-primary px-3.5 py-1.5 rounded-xl sm:rounded-full text-white text-xs font-extrabold cursor-pointer"
                          >
                            {lang === 'en' ? 'Sign in as KH001' : 'Xem lịch sử mẫu (KH001)'}
                          </button>
                        ) : null}
                        {activeCustomerId && (
                          <button
                            type="button"
                            onClick={() => setNavTab('orders')}
                            className={`${pastPurchaseData.latestOrder ? 'shrink-0' : 'flex-1 sm:flex-none'} px-2.5 sm:px-3 py-1.5 rounded-xl sm:rounded-full bg-white hover:bg-emerald-50 border border-emerald-200 text-[#0B5B33] text-[11px] sm:text-xs font-bold flex items-center justify-center whitespace-nowrap cursor-pointer`}
                          >
                            {lang === 'en' ? 'History →' : (
                              <>
                                <span className="sm:hidden">Tất cả đơn →</span>
                                <span className="hidden sm:inline">Tất cả đơn cũ →</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {pastPurchaseData.items.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        {pastPurchaseData.items.slice(0, 4).map(({ dish, orderCount, lastOrderDate }) => (
                          <div
                            key={dish.id}
                            className="p-2.5 rounded-2xl bg-white border border-[#E5DFD2] hover:border-emerald-300 shadow-2xs hover:shadow-sm transition-all flex items-center gap-3 group"
                          >
                            <img
                              src={dish.image_url}
                              alt={dish.name}
                              onClick={() => setSelectedDishModal(dish)}
                              className="w-14 h-14 rounded-xl object-cover shrink-0 cursor-pointer group-hover:scale-105 transition-transform"
                            />
                            <div className="min-w-0 flex-1">
                              <div
                                onClick={() => setSelectedDishModal(dish)}
                                className="font-extrabold text-xs text-[#123524] hover:text-[#0E6B3C] truncate cursor-pointer"
                              >
                                {dishDisplayName(dish, lang)}
                              </div>
                              <div className="text-[10.5px] text-emerald-700 font-semibold mt-0.5 truncate">
                                {lang === 'en' ? `Ordered ${orderCount}×` : `Đã mua ${orderCount} lần`}
                                {lastOrderDate ? ` • ${lastOrderDate.slice(5, 10)}` : ''}
                              </div>
                              <div className="flex items-center justify-between gap-1 mt-1.5">
                                <span className="text-xs font-extrabold text-[#0B5B33] tabular-nums whitespace-nowrap">
                                  {formatVND(dish.price)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => addToCart(dish.id)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-[#0B5B33] text-[#0B5B33] hover:text-white border border-emerald-200 text-[11px] font-extrabold flex items-center gap-1 transition-colors cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>{lang === 'en' ? 'Buy Again' : 'Mua lại'}</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="px-4 py-3 rounded-2xl bg-white/80 border border-dashed border-emerald-200 text-xs text-[#556B5E] flex items-center justify-between gap-2">
                        <span>
                          {activeCustomerId
                            ? lang === 'en'
                              ? 'No past dish history found for this account yet. Place your first order to build your favorites!'
                              : 'Tài khoản này chưa có lịch sử mua món trước đây. Hãy đặt món đầu tiên để lưu vào danh sách mua lại nhanh!'
                            : lang === 'en'
                            ? 'Switch to a member account to quickly buy again from your previous orders.'
                            : 'Chọn tài khoản thành viên ở góc trên phải để xem nhanh các món bạn từng mua.'}
                        </span>
                      </div>
                    )}
                  </section>

                  {/* 2. COMBO KHUYẾN MÃI (4 Curated Savings Bundles) */}
                  {promoCombos.length > 0 && (
                    <section className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h2 className="text-base sm:text-lg font-extrabold text-[#123524] flex items-center gap-2">
                            <Gift className="w-5 h-5 text-red-500" />
                            <span>{lang === 'en' ? 'Promotional Combos' : 'Combo Khuyến Mãi'}</span>
                            <span className="px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-600 text-[10.5px] font-extrabold">
                              {lang === 'en' ? 'Auto Voucher Savings' : 'Tự áp mã giảm giá'}
                            </span>
                          </h2>
                          <p className="text-xs text-[#556B5E]">
                            {lang === 'en'
                              ? 'Curated Vietnamese meal sets with automatic voucher discounts applied in cart'
                              : 'Set ăn kết hợp chuẩn vị, thêm trọn bộ vào giỏ hàng chỉ với 1 chạm & tự động áp ưu đãi'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setNavTab('promos')}
                          className="text-xs font-bold text-[#0E6B3C] hover:underline cursor-pointer"
                        >
                          {lang === 'en' ? 'All Promos & Vouchers →' : 'Xem tất cả ưu đãi →'}
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
                        {promoCombos.map((combo) => (
                          <div
                            key={combo.id}
                            className="bv-card bv-card-hover rounded-2xl overflow-hidden flex flex-col justify-between bg-white border border-[#E5DFD2]"
                          >
                            <div>
                              {/* Combo Photo Collage Strip */}
                              <div className="relative p-3 bg-gradient-to-br from-[#EEF8F2] via-[#FAF7F0] to-[#FFF6E9] border-b border-[#EFEAE0]">
                                <div className="flex items-center justify-between gap-1.5 mb-2.5">
                                  <span className={`px-2 py-0.5 rounded-full bg-gradient-to-r ${combo.accent} text-white text-[11px] font-extrabold shadow-2xs`}>
                                    {combo.badge}
                                  </span>
                                  {combo.discount > 0 && (
                                    <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[11px] font-extrabold whitespace-nowrap shadow-2xs">
                                      {lang === 'en' ? 'Save' : 'Tiết kiệm'} {formatVND(combo.discount)}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center -space-x-2.5">
                                  {combo.resolvedItems.map((it) => (
                                    <img
                                      key={it.id}
                                      src={it.dish.image_url}
                                      alt={it.dish.name}
                                      title={dishDisplayName(it.dish, lang)}
                                      className="w-12 h-12 rounded-full object-cover ring-2 ring-white shadow-sm"
                                    />
                                  ))}
                                  <span className="pl-4 text-[11px] font-bold text-[#3D594A]">
                                    {combo.resolvedItems.reduce((s, it) => s + it.qty, 0)} {lang === 'en' ? 'items' : 'món'}
                                  </span>
                                </div>
                              </div>

                              <div className="p-3.5 space-y-1.5">
                                <h3 className="font-extrabold text-sm text-[#123524] leading-snug">{combo.title}</h3>
                                <div className="text-[11px] text-[#556B5E] space-y-0.5">
                                  {combo.resolvedItems.map((it) => (
                                    <div key={it.id} className="flex items-center justify-between gap-1">
                                      <span className="truncate">• {dishDisplayName(it.dish, lang)}</span>
                                      <span className="text-[10.5px] font-bold text-[#0E6B3C] shrink-0">×{it.qty}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </div>

                            <div className="px-3.5 pb-3.5 pt-2 border-t border-gray-100 flex items-center justify-between gap-2">
                              <div>
                                {combo.discount > 0 && (
                                  <div className="text-[10.5px] text-gray-400 line-through tabular-nums">
                                    {formatVND(combo.originalTotal)}
                                  </div>
                                )}
                                <div className="text-[15px] font-extrabold text-[#0B5B33] tabular-nums whitespace-nowrap">
                                  {formatVND(combo.promoTotal)}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => addComboToCart(combo)}
                                className="bv-btn-primary px-3 py-1.5 rounded-xl text-white text-xs font-extrabold whitespace-nowrap cursor-pointer"
                              >
                                + {lang === 'en' ? 'Add Combo' : 'Chọn Combo'}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* 3. BEST SALE – BÁN CHẠY NHẤT (Top 4 Ranked by Real SQLite sold_30d) */}
                  {bestSellerDishes.length > 0 && (
                    <section className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h2 className="text-base sm:text-lg font-extrabold text-[#123524] flex items-center gap-2">
                            <Flame className="w-5 h-5 text-red-500" />
                            <span>{lang === 'en' ? 'Best Sale – Top Selling Dishes' : 'Best Sale – Món Bán Chạy Nhất'}</span>
                          </h2>
                          <p className="text-xs text-[#556B5E]">
                            {lang === 'en'
                              ? 'Most ordered Vietnamese favorites ranked by real customer demand'
                              : 'Top món ăn được thực khách Bếp Việt gọi nhiều nhất trong 30 ngày qua'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSortBy('recommended');
                            setCategoryFilter('ALL');
                            document.getElementById('bepviet-menu-section')?.scrollIntoView({ behavior: 'smooth' });
                          }}
                          className="text-xs font-bold text-[#0E6B3C] hover:underline cursor-pointer"
                        >
                          {lang === 'en' ? 'Browse Full Menu →' : 'Xem toàn bộ thực đơn →'}
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                        {bestSellerDishes.map((dish, idx) => {
                          const rankColors = [
                            'from-amber-400 to-orange-500 text-white',
                            'from-slate-400 to-slate-600 text-white',
                            'from-amber-600 to-amber-800 text-white',
                            'from-emerald-600 to-emerald-800 text-white',
                          ];
                          return (
                            <div
                              key={dish.id}
                              className="bv-card bv-card-hover rounded-2xl overflow-hidden flex flex-col justify-between group"
                            >
                              <div>
                                <div className="relative h-36 overflow-hidden bg-[#F4EFE5]">
                                  <img
                                    src={dish.image_url}
                                    alt={dish.name}
                                    onClick={() => setSelectedDishModal(dish)}
                                    className="w-full h-full object-cover group-hover:scale-108 transition-transform duration-500 cursor-pointer"
                                  />
                                  <span
                                    className={`absolute top-2 left-2 px-2.5 py-0.5 rounded-full bg-gradient-to-r ${rankColors[idx] || rankColors[3]} text-[10.5px] font-extrabold shadow-sm flex items-center gap-1`}
                                  >
                                    <TrendingUp className="w-3 h-3" />
                                    Top #{idx + 1} Best Sale
                                  </span>
                                  <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-black/65 backdrop-blur-xs text-amber-300 text-[11px] font-bold tabular-nums">
                                    {lang === 'en'
                                      ? `${formatNumber(dish.sold_30d || 0)} sold`
                                      : `Đã bán ${formatNumber(dish.sold_30d || 0)} phần`}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openDishReviewModal(dish);
                                    }}
                                    title={lang === 'en' ? 'View & rate this dish' : 'Xem & đánh giá món ăn'}
                                    className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-white/95 hover:bg-amber-50 text-[#123524] text-[10.5px] font-extrabold inline-flex items-center gap-1 shadow-xs border border-amber-200/80 cursor-pointer transition-colors"
                                  >
                                    <Star className={`w-3 h-3 ${Number(dish.review_count || 0) > 0 ? 'fill-amber-400 text-amber-500' : 'text-amber-500'}`} />
                                    <span className="tabular-nums">
                                      {Number(dish.review_count || 0) > 0
                                        ? `${Number(dish.avg_rating).toFixed(1)} (${dish.review_count})`
                                        : lang === 'en'
                                        ? 'Rate'
                                        : 'Đánh giá'}
                                    </span>
                                  </button>
                                </div>
                                <div className="p-3">
                                  <div
                                    onClick={() => setSelectedDishModal(dish)}
                                    className="font-extrabold text-[13.5px] text-[#123524] hover:text-[#0E6B3C] truncate cursor-pointer"
                                  >
                                    {dishDisplayName(dish, lang)}
                                  </div>
                                  <p className="text-[11px] text-[#5C7063] line-clamp-1 mt-0.5">
                                    {dishDisplayDesc(dish, lang)}
                                  </p>
                                </div>
                              </div>
                              <div className="px-3 pb-3 pt-1 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[15px] font-extrabold text-[#0B5B33] tabular-nums whitespace-nowrap">
                                    {formatVND(dish.price)}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setSelectedDishModal(dish)}
                                    className="text-xs font-semibold text-[#5E7466] hover:text-[#0B5B33] underline cursor-pointer"
                                  >
                                    {tKey(lang, 'recipeBtn')}
                                  </button>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    addToCart(dish.id);
                                    setCartDrawerOpen(true);
                                  }}
                                  className="bv-btn-primary w-full py-2 rounded-xl text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                  <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
                                  <span>{lang === 'en' ? 'Buy Now' : 'Mua ngay'}</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {/* 4 & 5. GỢI Ý MÓN (Smart Pairing) + ĐỀ XUẤT MÓN (Personalized Discovery) */}
                  <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* 4. Gợi Ý Món */}
                    <div className="bv-card rounded-3xl p-4 sm:p-5 space-y-3 bg-gradient-to-br from-white to-[#FFFDF6]">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
                            <Sparkles className="w-4 h-4" />
                          </div>
                          <div>
                            <h2 className="text-sm sm:text-base font-extrabold text-[#123524]">
                              {lang === 'en' ? 'Meal Pairing Suggestions' : 'Gợi Ý Món Ăn Kèm'}
                            </h2>
                            <p className="text-[11px] text-[#556B5E]">{suggestedMeta.subtitle}</p>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {suggestedMeta.items.map(({ dish, reason }) => (
                          <div
                            key={dish.id}
                            className="p-2.5 rounded-2xl bg-[#FBF9F4] hover:bg-white border border-[#EAE4D7] hover:border-amber-300 transition-all flex items-center gap-2.5 group"
                          >
                            <img
                              src={dish.image_url}
                              alt={dish.name}
                              onClick={() => setSelectedDishModal(dish)}
                              className="w-13 h-13 rounded-xl object-cover shrink-0 cursor-pointer group-hover:scale-105 transition-transform"
                            />
                            <div className="min-w-0 flex-1">
                              <span className="inline-block px-1.5 py-0.5 rounded bg-amber-100/80 text-amber-800 text-[11px] font-extrabold">
                                {reason}
                              </span>
                              <div
                                onClick={() => setSelectedDishModal(dish)}
                                className="font-extrabold text-xs text-[#123524] hover:text-[#0E6B3C] truncate mt-0.5 cursor-pointer"
                              >
                                {dishDisplayName(dish, lang)}
                              </div>
                              <div className="flex items-center justify-between gap-1 mt-1">
                                <span className="text-xs font-extrabold text-[#0B5B33] tabular-nums">
                                  {formatVND(dish.price)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => addToCart(dish.id)}
                                  className="px-2 py-0.5 rounded-lg bg-[#0E6B3C] hover:bg-[#094D2B] text-white text-[10.5px] font-bold cursor-pointer"
                                >
                                  + {lang === 'en' ? 'Add' : 'Thêm'}
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* 5. Đề Xuất Món */}
                    <div className="bv-card rounded-3xl p-4 sm:p-5 space-y-3 bg-gradient-to-br from-white to-[#F4FBF7]">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200 text-[#0E6B3C] flex items-center justify-center shrink-0">
                            <ThumbsUp className="w-4 h-4" />
                          </div>
                          <div>
                            <h2 className="text-sm sm:text-base font-extrabold text-[#123524]">
                              {lang === 'en' ? 'Recommended For You' : 'Đề Xuất Món Dành Riêng Cho Bạn'}
                            </h2>
                            <p className="text-[11px] text-[#556B5E]">
                              {lang === 'en'
                                ? 'Signature regional dishes you should try next'
                                : 'Những món đặc sắc 3 miền bạn chưa thử gần đây – rất đáng thưởng thức'}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setRecommendSeed((s) => s + 1)}
                          className="px-2.5 py-1 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#0B5B33] text-[11px] font-extrabold flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>{lang === 'en' ? 'Refresh' : 'Đổi đề xuất'}</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {recommendedDishes.map(({ dish, tag }) => (
                          <div
                            key={dish.id}
                            className="p-2.5 rounded-2xl bg-[#F7FBF8] hover:bg-white border border-emerald-100 hover:border-emerald-300 transition-all flex items-center gap-2.5 group"
                          >
                            <img
                              src={dish.image_url}
                              alt={dish.name}
                              onClick={() => setSelectedDishModal(dish)}
                              className="w-13 h-13 rounded-xl object-cover shrink-0 cursor-pointer group-hover:scale-105 transition-transform"
                            />
                            <div className="min-w-0 flex-1">
                              <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-100 text-[#0B5B33] text-[11px] font-extrabold">
                                {tag} • {regionDisplay(dish.region, lang)}
                              </span>
                              <div
                                onClick={() => setSelectedDishModal(dish)}
                                className="font-extrabold text-xs text-[#123524] hover:text-[#0E6B3C] truncate mt-0.5 cursor-pointer"
                              >
                                {dishDisplayName(dish, lang)}
                              </div>
                              <div className="flex items-center justify-between gap-1 mt-1">
                                <span className="text-xs font-extrabold text-[#0B5B33] tabular-nums">
                                  {formatVND(dish.price)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => addToCart(dish.id)}
                                  className="px-2 py-0.5 rounded-lg bg-[#0E6B3C] hover:bg-[#094D2B] text-white text-[10.5px] font-bold cursor-pointer"
                                >
                                  + {lang === 'en' ? 'Add' : 'Chọn'}
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </section>
                </>
              )}

              {/* MENU SECTION */}
              <section id="bepviet-menu-section" className="space-y-3.5 pt-1 scroll-mt-24">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h2 className="text-lg font-extrabold text-[#123524] flex items-center gap-1.5 mr-1">
                      <UtensilsCrossed className="w-4.5 h-4.5 text-[#0E6B3C]" />
                      <span>
                        {tKey(lang, 'menu')} ({filteredMenu.length})
                      </span>
                    </h2>
                    {categoryCards.map((cat) => (
                      <button
                        key={cat.id}
                        onClick={() => setCategoryFilter(cat.id)}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all duration-200 active:scale-95 cursor-pointer ${
                          categoryFilter === cat.id
                            ? 'bg-gradient-to-r from-[#0E6B3C] to-[#0B5B33] text-white shadow-[0_4px_12px_-3px_rgba(11,91,51,0.45)]'
                            : 'bg-white border border-[#E4DEC9] text-[#2F4739] hover:bg-emerald-50 hover:border-emerald-300'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap w-full lg:w-auto">
                    <select
                      value={regionFilter}
                      onChange={(e) => setRegionFilter(e.target.value)}
                      className="px-3 py-1.5 rounded-full bg-white border border-[#E4DEC9] text-xs font-semibold text-[#233B2C] cursor-pointer"
                    >
                      <option value="ALL">{tKey(lang, 'allRegions')}</option>
                      <option value="Miền Bắc">{regionDisplay('Miền Bắc', lang)}</option>
                      <option value="Miền Trung">{regionDisplay('Miền Trung', lang)}</option>
                      <option value="Miền Nam">{regionDisplay('Miền Nam', lang)}</option>
                      <option value="Toàn quốc">{regionDisplay('Toàn quốc', lang)}</option>
                    </select>

                    <div className="relative flex items-center">
                      <ArrowUpDown className="w-3.5 h-3.5 text-[#0E6B3C] absolute left-3 pointer-events-none" />
                      <select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value)}
                        aria-label="Sort dishes"
                        className="pl-8 pr-3 py-1.5 rounded-full bg-white border border-[#E4DEC9] text-xs font-semibold text-[#233B2C] cursor-pointer"
                      >
                        <option value="recommended">{tKey(lang, 'sortPopular')}</option>
                        <option value="price_asc">{tKey(lang, 'sortPriceAsc')}</option>
                        <option value="price_desc">{tKey(lang, 'sortPriceDesc')}</option>
                        <option value="name_asc">{tKey(lang, 'sortNameAsc')}</option>
                      </select>
                    </div>

                    <div className="relative flex-1 min-w-[180px] sm:w-56">
                      <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={tKey(lang, 'searchDishPlaceholder')}
                        className="w-full pl-8 pr-3 py-1.5 rounded-full bg-white border border-[#E4DEC9] text-xs focus:outline-none focus:border-[#0E6B3C]"
                      />
                    </div>
                  </div>
                </div>

                {/* Dish Grid: Spacious Full-Width 4-column layout on laptop & desktop */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {filteredMenu.map((dish) => {
                    const inCart = cart.find((c) => c.menu_item_id === dish.id);
                    const isBestSeller = dish.is_featured || dish.sold_30d >= 550;
                    return (
                      <div
                        key={dish.id}
                        className={`bv-card bv-card-hover rounded-2xl overflow-hidden flex flex-col justify-between group ${
                          inCart ? 'ring-2 ring-[#0E6B3C]/45 border-[#0E6B3C]/50' : ''
                        }`}
                      >
                        <div>
                          <div className="relative h-38 overflow-hidden bg-[#F4EFE5]">
                            <img
                              src={dish.image_url}
                              alt={dish.name}
                              onClick={() => setSelectedDishModal(dish)}
                              className="w-full h-full object-cover group-hover:scale-108 transition-transform duration-500 ease-out cursor-pointer"
                            />
                            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/45 via-black/10 to-transparent opacity-70 group-hover:opacity-95 transition-opacity duration-300" />
                            <div className="absolute top-2 left-2 flex flex-wrap gap-1">
                              {isBestSeller && (
                                <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-[#EF4444] to-[#DC2626] text-white text-[11px] font-extrabold flex items-center gap-0.5 shadow-sm">
                                  <Flame className="w-3 h-3" /> {tKey(lang, 'bestSeller')}
                                </span>
                              )}
                              {dish.is_vegetarian ? (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-100/95 backdrop-blur-xs text-emerald-900 text-[11px] font-extrabold flex items-center gap-0.5 shadow-2xs">
                                  <Leaf className="w-3 h-3" /> {tKey(lang, 'vegTag')}
                                </span>
                              ) : null}
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openDishReviewModal(dish);
                              }}
                              title={lang === 'en' ? 'View & rate this dish' : 'Xem & đánh giá món ăn'}
                              className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-white/95 hover:bg-amber-50 text-[#123524] text-[10.5px] font-extrabold inline-flex items-center gap-1 shadow-xs border border-amber-200/80 cursor-pointer transition-colors"
                            >
                              <Star className={`w-3 h-3 ${Number(dish.review_count || 0) > 0 ? 'fill-amber-400 text-amber-500' : 'text-amber-500'}`} />
                              <span className="tabular-nums">
                                {Number(dish.review_count || 0) > 0
                                  ? `${Number(dish.avg_rating).toFixed(1)} (${dish.review_count})`
                                  : lang === 'en'
                                  ? 'Rate'
                                  : 'Đánh giá'}
                              </span>
                            </button>
                            <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/60 backdrop-blur-xs text-white text-[11px] font-semibold">
                              {regionDisplay(dish.region, lang)}
                            </span>
                          </div>

                          <div className="p-3.5">
                            <div className="flex items-start justify-between gap-2">
                              <h3
                                onClick={() => setSelectedDishModal(dish)}
                                className="font-extrabold text-[13.5px] text-[#143623] hover:text-[#0E6B3C] cursor-pointer leading-snug"
                              >
                                {dishDisplayName(dish, lang)}
                              </h3>
                              <span className="text-[11px] font-mono text-gray-400 shrink-0">{dish.id}</span>
                            </div>
                            <p className="text-xs text-[#5C7063] line-clamp-2 mt-1 leading-relaxed">
                              {dishDisplayDesc(dish, lang)}
                            </p>
                          </div>
                        </div>

                        <div className="px-3.5 pb-3.5 pt-1 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[15px] font-extrabold text-[#0B5B33] whitespace-nowrap tabular-nums">
                              {formatVND(dish.price)}
                            </span>
                            <div className="flex items-center gap-2.5">
                              <button
                                type="button"
                                onClick={() => openDishReviewModal(dish)}
                                className="text-[11.5px] font-bold text-amber-700 hover:text-amber-800 inline-flex items-center gap-0.5 cursor-pointer"
                              >
                                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                                <span>{lang === 'en' ? 'Rate' : 'Đánh giá'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedDishModal(dish)}
                                className="text-xs font-semibold text-[#5E7466] hover:text-[#0B5B33] underline cursor-pointer"
                              >
                                {tKey(lang, 'recipeBtn')}
                              </button>
                            </div>
                          </div>

                          {inCart ? (
                            <div className="flex items-center justify-between bg-emerald-50 border border-emerald-300 rounded-xl px-2.5 py-1.5 shadow-2xs">
                              <button
                                onClick={() => updateCartQty(dish.id, -1)}
                                className="w-6 h-6 rounded-lg bg-white border border-emerald-200 hover:bg-emerald-100 flex items-center justify-center text-[#0B5B33] transition active:scale-90 cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="text-xs font-extrabold text-[#0B5B33]">
                                {tKey(lang, 'selectedQty')}: {inCart.qty}
                              </span>
                              <button
                                onClick={() => updateCartQty(dish.id, 1)}
                                className="w-6 h-6 rounded-lg bg-[#0B5B33] hover:bg-[#084426] text-white flex items-center justify-center transition active:scale-90 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => addToCart(dish.id)}
                              className="w-full py-2 rounded-xl border border-[#0E6B3C]/40 hover:bg-[#0B5B33] hover:border-[#0B5B33] hover:text-white text-[#0B5B33] text-xs font-bold flex items-center justify-center gap-1.5 transition-all duration-200 active:scale-97 cursor-pointer"
                            >
                              <ShoppingCart className="w-3.5 h-3.5" />
                              <span>{tKey(lang, 'addToCart')}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}
        </div>
      </main>

      {/* NATIVE MOBILE BOTTOM TAB BAR (< 768px — frees top header height & keeps navigation thumb-friendly) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-lg border-t border-emerald-200/80 shadow-[0_-8px_24px_-8px_rgba(6,52,28,0.18)] px-1 pt-1 pb-[max(0.35rem,env(safe-area-inset-bottom))] grid grid-cols-5 gap-0.5"
      >
        {[
          { id: 'home', label: tKey(lang, 'home'), icon: Home },
          { id: 'about', label: tKey(lang, 'about'), icon: Info },
          { id: 'menu', label: tKey(lang, 'menu'), icon: UtensilsCrossed },
          { id: 'promos', label: tKey(lang, 'promotions'), icon: Gift },
          { id: 'orders', label: tKey(lang, 'myOrders'), icon: Receipt },
        ].map((t) => {
          const Icon = t.icon;
          const active = navTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setNavTab(t.id);
                window.scrollTo({ top: 0, behavior: 'instant' });
              }}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-1 px-0.5 rounded-xl text-[10px] leading-tight whitespace-nowrap transition-all duration-200 cursor-pointer active:scale-95 ${
                active
                  ? 'bg-emerald-50/95 text-[#0B5B33] font-extrabold'
                  : 'text-[#526B5E] hover:text-[#0B5B33] font-semibold'
              }`}
            >
              <span
                className={`pointer-events-none absolute top-0 left-3 right-3 h-[2.5px] rounded-b-full bg-[#0E6B3C] transition-all duration-200 ${
                  active ? 'opacity-100 scale-x-100' : 'opacity-0 scale-x-0'
                }`}
              />
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'stroke-[2.4]' : 'stroke-[1.9]'}`} />
              <span className="truncate max-w-full">{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* FLOATING QUICK CART BAR (Desktop only; mobile/tablet uses sticky header cart button + bottom tab bar) */}
      {cart.length > 0 && !cartDrawerOpen && (
        <div className="hidden md:block fixed bottom-5 right-5 z-40">
          <button
            type="button"
            onClick={() => setCartDrawerOpen(true)}
            className="bv-scale-in bv-btn-primary px-4.5 py-3 rounded-full text-white flex items-center gap-3 shadow-[0_14px_34px_-6px_rgba(9,77,43,0.58)] border border-emerald-400/35 cursor-pointer"
          >
            <div className="relative flex items-center justify-center w-9 h-9 rounded-full bg-gradient-to-br from-[#FEF3C7] to-[#FDE68A] border-[1.5px] border-[#F59E0B] shadow-xs shrink-0">
              <ShoppingCart className="w-4 h-4 text-[#094D2B] shrink-0" />
              <span className="absolute -top-1.5 -right-1.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#DC2626] text-white text-[9px] font-extrabold leading-none flex items-center justify-center tabular-nums shadow-xs">
                {(() => {
                  const n = cart.reduce((s, i) => s + i.qty, 0);
                  return n > 99 ? '99+' : n;
                })()}
              </span>
            </div>
            <div className="text-left leading-tight">
              <div className="text-[11px] text-emerald-100/95 font-semibold">
                {tKey(lang, 'viewCartFloating')}
              </div>
              <div className="text-sm font-extrabold tabular-nums whitespace-nowrap">{formatVND(totalPayable)} →</div>
            </div>
          </button>
        </div>
      )}

      {/* SLIDE-OVER CART DRAWER (Inspired by Claude — Keeps Storefront Spacious & Full-Width!) */}
      {cartDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            onClick={() => setCartDrawerOpen(false)}
            className="fixed inset-0 bg-black/45 backdrop-blur-xs bv-fade-in"
          />
          <aside
            role="dialog"
            aria-label={tKey(lang, 'cart')}
            className="relative z-10 w-full max-w-[430px] h-full bg-white shadow-2xl border-l border-[#E4DEC9] bv-drawer-in flex flex-col p-5 gap-3"
          >
            {/* Cart Header — Clean Isolated Close Button */}
            <div className="flex items-center justify-between border-b border-[#EFEAE0] pb-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-[#0B5B33] flex items-center justify-center">
                  <ShoppingCart className="w-4 h-4" />
                </div>
                <h2 className="font-extrabold text-base text-[#123524]">
                  {tKey(lang, 'cart')} ({cart.reduce((s, i) => s + i.qty, 0)})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCartDrawerOpen(false)}
                aria-label="Close cart"
                title={lang === 'en' ? 'Close cart' : 'Đóng giỏ hàng'}
                className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 hover:text-gray-900 flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Channel & Table Selector */}
            <div className="grid grid-cols-2 gap-2 bg-[#F7FAF7] p-2 rounded-2xl border border-emerald-100 text-xs shrink-0">
              <div>
                <label className="block text-[11px] text-gray-500 font-semibold mb-0.5">{tKey(lang, 'diningMode')}</label>
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value)}
                  className="w-full font-bold text-[#0B5B33] bg-white border border-emerald-200 rounded-lg px-2 py-1 focus:outline-none"
                >
                  <option value="Tại quán">{tKey(lang, 'dineIn')}</option>
                  <option value="Mang đi">{tKey(lang, 'takeaway')}</option>
                  <option value="Giao hàng">{tKey(lang, 'delivery')}</option>
                </select>
              </div>
              {channel === 'Tại quán' ? (
                <div>
                  <label className="block text-[11px] text-gray-500 font-semibold mb-0.5">{tKey(lang, 'chooseTable')}</label>
                  <select
                    value={tableId}
                    onChange={(e) => setTableId(e.target.value)}
                    className="w-full font-bold text-[#0B5B33] bg-white border border-emerald-200 rounded-lg px-2 py-1 focus:outline-none"
                  >
                    {tables.map((t) => (
                      <option key={t.id} value={t.id}>
                        {lang === 'en' ? `Table ${t.id.slice(1)} (${t.capacity} seats)` : `${t.name} (${t.capacity} chỗ)`}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] text-gray-500 font-semibold mb-0.5">{tKey(lang, 'memberTitle')}</label>
                  <div className="font-bold text-[#0B5B33] px-2 py-1 truncate">{activeCustomerId || tKey(lang, 'guestLabel')}</div>
                </div>
              )}
            </div>

            {/* Cart Items Sub-header — Clear Cart Safely Separated Below */}
            {cart.length > 0 && (
              <div className="flex items-center justify-between px-1 shrink-0">
                <span className="text-[11.5px] font-bold text-[#486353]">
                  {lang === 'en' ? 'Selected Items' : 'Món đã chọn'} ({cart.reduce((s, i) => s + i.qty, 0)})
                </span>
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200/80 text-red-600 text-[11px] font-bold transition-colors cursor-pointer active:scale-95"
                >
                  <Trash2 className="w-3 h-3 shrink-0" />
                  <span>{lang === 'en' ? 'Clear Cart' : 'Xóa giỏ hàng'}</span>
                </button>
              </div>
            )}

            {/* Scrollable Cart Items */}
            <div className="flex-1 overflow-y-auto space-y-2 pr-0.5 min-h-[100px]">
              {cartEnriched.length === 0 ? (
                <div className="py-6 text-center text-xs text-gray-400">{tKey(lang, 'emptyCart')}</div>
              ) : (
                cartEnriched.map((item) => (
                  <div key={item.menu_item_id} className="p-2 rounded-2xl bg-[#FBF9F5] border border-[#EDE7DB] space-y-1.5">
                    <div className="flex items-center gap-2">
                      <img src={item.dish.image_url} alt={item.dish.name} className="w-11 h-11 rounded-xl object-cover shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-1">
                          <span className="font-bold text-xs text-[#143623] truncate">{dishDisplayName(item.dish, lang)}</span>
                          <button onClick={() => removeFromCart(item.menu_item_id)} className="text-gray-400 hover:text-red-500 cursor-pointer">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="flex items-center justify-between mt-1">
                          <span className="font-extrabold text-xs text-[#0B5B33] whitespace-nowrap tabular-nums">{formatVND(item.lineTotal)}</span>
                          <div className="flex items-center gap-1.5 bg-white border border-gray-200 rounded-lg px-1.5 py-0.5">
                            <button onClick={() => updateCartQty(item.menu_item_id, -1)} className="text-gray-600 cursor-pointer">
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="text-xs font-bold w-4 text-center">{item.qty}</span>
                            <button onClick={() => updateCartQty(item.menu_item_id, 1)} className="text-[#0B5B33] font-bold cursor-pointer">
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={item.item_note}
                      onChange={(e) => updateCartNote(item.menu_item_id, e.target.value)}
                      placeholder={tKey(lang, 'itemNotePlaceholder')}
                      className="w-full px-2 py-1 rounded-lg bg-white border border-[#E5DFD2] text-[11px] focus:outline-none focus:border-[#0E6B3C]"
                    />
                  </div>
                ))
              )}
            </div>

            {/* Pinned Checkout Summary & CTA */}
            <div className="border-t border-[#EFEAE0] pt-2.5 space-y-2 text-xs shrink-0">
              <div className="flex items-center justify-between font-semibold text-gray-700">
                <span>{tKey(lang, 'subtotal')}</span>
                <span className="font-bold text-sm text-[#143623] whitespace-nowrap tabular-nums">{formatVND(subtotal)}</span>
              </div>

              {/* Voucher Pills */}
              <div className="flex items-center justify-between gap-1.5 flex-wrap bg-[#F7FAF7] p-2 rounded-xl border border-emerald-200/80">
                <span className="font-bold text-[11px] text-[#0B5B33] flex items-center gap-1">
                  <Tag className="w-3 h-3" /> Voucher:
                </span>
                <div className="flex gap-1 flex-wrap">
                  {vouchers.map((v) => {
                    const eligible = subtotal >= v.min_order_value;
                    const active = selectedVoucher === v.code;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedVoucher(active ? '' : v.code)}
                        className={`px-2 py-0.5 rounded-lg border text-[11px] font-bold whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-[#0B5B33] text-white border-[#0B5B33]'
                            : eligible
                            ? 'bg-white text-[#0B5B33] border-emerald-300'
                            : 'bg-gray-100 text-gray-400 border-gray-200'
                        }`}
                      >
                        {v.code} (-{v.discount_value / 1000}k)
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Points Toggle */}
              <div className="p-2 rounded-xl bg-[#FFFDF7] border border-amber-200/80 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-[11.5px] text-[#1A2E22] flex items-center gap-1">
                      <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400 shrink-0" />
                      <span className="truncate">{tKey(lang, 'usePoints')}</span>
                    </div>
                    <div className="text-[11px] text-gray-500 truncate">
                      {activeCustomerId
                        ? `${tKey(lang, 'pointsAvailableHint')}: ${formatNumber(availablePoints)}`
                        : tKey(lang, 'selectMemberHint')}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={usePointsToggle && Boolean(activeCustomerId)}
                    disabled={!activeCustomerId || availablePoints <= 0}
                    onChange={(e) => setUsePointsToggle(e.target.checked)}
                    className="w-4 h-4 accent-[#0B5B33] cursor-pointer shrink-0"
                  />
                </div>
                {usePointsToggle && activeCustomerId && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-gray-600">{tKey(lang, 'pointsToUse')}</span>
                    <FormattedNumberInput
                      value={pointsInput}
                      max={maxRedeemablePoints}
                      onChange={(n) => setPointsInput(Math.max(0, Math.min(maxRedeemablePoints, n)))}
                      placeholder="0"
                      className="w-28 px-2 py-0.5 rounded-lg bg-white border border-amber-300 text-right font-bold tabular-nums text-[#0B5B33] focus:outline-none focus:border-[#0E6B3C]"
                    />
                  </div>
                )}
              </div>

              <div className="space-y-1 text-[11px] bg-[#FAFBF9] border border-[#E6E0D4] rounded-xl px-2.5 py-2">
                <div className="flex justify-between text-gray-600">
                  <span>{lang === 'en' ? 'Subtotal' : 'Tạm tính (tiền món)'}</span>
                  <span className="whitespace-nowrap font-semibold tabular-nums">{formatVND(subtotal)}</span>
                </div>
                {voucherDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>{tKey(lang, 'voucherDiscountLabel')} ({activeVoucherObj?.code})</span>
                    <span className="whitespace-nowrap tabular-nums">-{formatVND(voucherDiscount)}</span>
                  </div>
                )}
                {pointsDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>{tKey(lang, 'pointsDiscountLabel')}</span>
                    <span className="whitespace-nowrap tabular-nums">-{formatVND(pointsDiscount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-gray-700">
                  <span>{lang === 'en' ? `VAT (${storeInfo.vatRate}%)` : `Thuế GTGT (VAT ${storeInfo.vatRate}%)`}</span>
                  <span className="whitespace-nowrap font-semibold tabular-nums">+{formatVND(vatAmount)}</span>
                </div>
                <div className="flex justify-between text-gray-700">
                  <span>{lang === 'en' ? `Service fee (${storeInfo.serviceFeeRate}%)` : `Phí dịch vụ (DV ${storeInfo.serviceFeeRate}%)`}</span>
                  <span className="whitespace-nowrap font-semibold tabular-nums">+{formatVND(serviceFeeAmount)}</span>
                </div>
              </div>

              {/* Total Payable Box — NEVER wraps đ */}
              <div className="p-2.5 rounded-2xl bg-[#EEF8F2] border border-emerald-200 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-extrabold text-xs text-[#123524]">{tKey(lang, 'totalPayable')}</div>
                  {activeCustomerId && projectedPoints > 0 && (
                    <div className="text-[11px] text-[#0E6B3C] font-semibold truncate">
                      {tKey(lang, 'projectedPointsPrefix')} +{formatNumber(projectedPoints)} {tKey(lang, 'projectedPointsSuffix')}
                    </div>
                  )}
                </div>
                <span className="text-lg font-extrabold text-[#0B5B33] whitespace-nowrap tabular-nums">
                  {formatVND(totalPayable)}
                </span>
              </div>

              <button
                onClick={handleSubmitOrderRequest}
                disabled={submitting || cartEnriched.length === 0}
                className="bv-btn-primary w-full py-2.5 rounded-xl disabled:opacity-50 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <BellRing className="w-4 h-4 shrink-0" />
                <span>{submitting ? tKey(lang, 'sendingRequest') : tKey(lang, 'callStaffConfirm')}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setCartDrawerOpen(false);
                  setShowCallModal(true);
                }}
                className="w-full py-1.5 rounded-xl bg-white hover:bg-amber-50 border border-[#E2DACB] hover:border-amber-300 text-[11.5px] font-bold text-[#3B5243] flex items-center justify-center gap-1.5 transition-all active:scale-98 cursor-pointer"
              >
                <PhoneCall className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>{tKey(lang, 'callStaffSupport')} ({tableId})</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Flagship 4-Column Professional Brand Footer */}
      <footer className="relative mt-12 overflow-hidden bg-gradient-to-b from-[#083D22] via-[#062E19] to-[#042011] text-emerald-100/85 border-t-2 border-amber-400/45 shadow-[0_-10px_30px_-14px_rgba(4,32,17,0.45)]">
        {/* Subtle Ambient Culinary Glow */}
        <div className="pointer-events-none absolute -top-24 -left-16 w-72 h-72 rounded-full bg-emerald-400/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-1/4 w-80 h-80 rounded-full bg-amber-400/10 blur-3xl" />

        <div className="relative max-w-[1360px] mx-auto px-5 lg:px-6 pt-10 pb-20 md:pb-20">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8">
            {/* Column 1: Brand Identity & Story */}
            <div className="lg:col-span-4 space-y-3.5">
              <button
                type="button"
                onClick={() => {
                  setNavTab('home');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="text-left cursor-pointer hover:opacity-95 transition-opacity"
              >
                <BrandLogo light size="md" />
              </button>
              <p className="text-xs text-emerald-100/80 leading-relaxed max-w-sm">
                {lang === 'en'
                  ? 'Preserving authentic Northern, Central, and Southern Vietnamese heritage flavors with fresh morning ingredients and 12-hour slow-simmered broths—warm as a home-cooked meal.'
                  : 'Gìn giữ tinh hoa ẩm thực 3 miền Bắc – Trung – Nam với nguyên liệu tươi tuyển chọn mỗi sáng và nước dùng ninh xương chậm 12 giờ – ấm cúng, tròn vị như bữa cơm nhà.'}
              </p>
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {[
                  lang === 'en' ? 'Fresh Daily Ingredients' : 'Nguyên liệu tươi mỗi ngày',
                  lang === 'en' ? '20 Dining Tables' : '20 bàn thoáng mát',
                  lang === 'en' ? 'Member Rewards' : 'Tích điểm thành viên',
                ].map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/8 border border-white/12 text-[10.5px] font-semibold text-emerald-100"
                  >
                    <CheckCircle2 className="w-3 h-3 text-amber-300 shrink-0" />
                    <span>{tag}</span>
                  </span>
                ))}
              </div>

              {/* Social Media Channels: Meta, Zalo, Google, TikTok */}
              <div className="pt-2 space-y-2">
                <div className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-200/70">
                  {lang === 'en' ? 'Connect with us' : 'Kết nối với chúng tôi'}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {/* Meta */}
                  <a
                    href="https://www.facebook.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Meta / Facebook"
                    aria-label="Meta"
                    className="group inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-[#0866FF] border border-white/15 hover:border-[#0866FF] text-white text-[11px] font-bold transition-all duration-200 hover:-translate-y-0.5 shadow-2xs"
                  >
                    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" fill="none">
                      <path
                        d="M6.6 17.5c-2.1 0-3.6-1.7-3.6-4.4 0-3.2 1.8-6.6 4.4-6.6 1.8 0 3.1 1.4 4.6 3.9 1.5-2.5 2.8-3.9 4.6-3.9 2.6 0 4.4 3.4 4.4 6.6 0 2.7-1.5 4.4-3.6 4.4-1.7 0-2.9-1.1-4.6-3.8l-.8-1.3-.8 1.3c-1.7 2.7-2.9 3.8-4.6 3.8Zm.8-8.8c-1.3 0-2.3 2.1-2.3 4.4 0 1.4.6 2.2 1.5 2.2.9 0 1.7-.8 3.2-3.2l.5-.8-.5-.8c-1.1-1.6-1.7-1.8-2.4-1.8Zm9.2 0c-.7 0-1.3.2-2.4 1.8l-.5.8.5.8c1.5 2.4 2.3 3.2 3.2 3.2.9 0 1.5-.8 1.5-2.2 0-2.3-1-4.4-2.3-4.4Z"
                        fill="currentColor"
                      />
                    </svg>
                    <span>Meta</span>
                  </a>

                  {/* Zalo */}
                  <a
                    href="https://zalo.me"
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Zalo OA"
                    aria-label="Zalo"
                    className="group inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-[#0068FF] border border-white/15 hover:border-[#0068FF] text-white text-[11px] font-bold transition-all duration-200 hover:-translate-y-0.5 shadow-2xs"
                  >
                    <span className="w-4 h-4 rounded-md bg-[#0068FF] group-hover:bg-white text-white group-hover:text-[#0068FF] text-[11px] font-black flex items-center justify-center leading-none shrink-0 transition-colors">
                      Z
                    </span>
                    <span>Zalo</span>
                  </a>

                  {/* Google */}
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(storeInfo.address || 'Đường Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Google / Google Maps"
                    aria-label="Google"
                    className="group inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white border border-white/15 hover:border-white text-white hover:text-[#1F2937] text-[11px] font-bold transition-all duration-200 hover:-translate-y-0.5 shadow-2xs"
                  >
                    <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0">
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z" />
                      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.7 2.87c2.16-2 3.72-4.94 3.72-8.69Z" />
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09L2.18 7.07C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84Z" />
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.7-2.87c-.98.66-2.23 1.06-3.58 1.06-2.86 0-5.29-1.93-6.16-4.53L2.18 16.93C3.99 20.53 7.7 23 12 23Z" />
                    </svg>
                    <span>Google</span>
                  </a>

                  {/* TikTok */}
                  <a
                    href="https://www.tiktok.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    title="TikTok"
                    aria-label="TikTok"
                    className="group inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-[#111111] border border-white/15 hover:border-white/40 text-white text-[11px] font-bold transition-all duration-200 hover:-translate-y-0.5 shadow-2xs"
                  >
                    <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0" fill="currentColor">
                      <path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6 0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48Z" />
                    </svg>
                    <span>TikTok</span>
                  </a>
                </div>
              </div>
            </div>

            {/* Column 2: Quick Navigation */}
            <div className="lg:col-span-2 space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                {lang === 'en' ? 'Explore' : 'Khám phá'}
              </h4>
              <ul className="space-y-2 text-xs">
                {[
                  { id: 'home', label: tKey(lang, 'home') },
                  { id: 'about', label: tKey(lang, 'about') },
                  { id: 'menu', label: `${tKey(lang, 'menu')} (${activeMenuList.length}+)` },
                  { id: 'promos', label: lang === 'en' ? 'Combos & Vouchers' : 'Combo & Ưu đãi' },
                  { id: 'orders', label: tKey(lang, 'myOrders') },
                ].map((link) => (
                  <li key={link.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setNavTab(link.id);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="text-emerald-100/80 hover:text-amber-300 hover:translate-x-1 transition-all inline-flex items-center gap-1.5 font-medium cursor-pointer"
                    >
                      <span className="w-1 h-1 rounded-full bg-amber-300/75" />
                      <span>{link.label}</span>
                    </button>
                  </li>
                ))}
                  <li>
                    <button
                      type="button"
                      onClick={() => setShowFeedbackModal(true)}
                      className="text-emerald-100/80 hover:text-amber-300 hover:translate-x-1 transition-all inline-flex items-center gap-1.5 font-medium cursor-pointer"
                    >
                      <span className="w-1 h-1 rounded-full bg-amber-300/75" />
                      <span>{lang === 'en' ? 'Send Feedback' : 'Góp ý kiến'}</span>
                    </button>
                  </li>
              </ul>
            </div>

            {/* Column 3: Contact & Opening Hours (Live Synced with storeInfo) */}
            <div className="lg:col-span-3 space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                {lang === 'en' ? 'Contact & Hours' : 'Liên hệ & Giờ mở cửa'}
              </h4>
              <div className="space-y-2.5 text-xs">
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-[10.5px] uppercase tracking-wide text-emerald-200/65 font-bold">
                      {lang === 'en' ? 'Address' : 'Địa chỉ quán'}
                    </div>
                    <div className="text-white font-semibold leading-snug mt-0.5">{storeInfo.address}</div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <PhoneCall className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-[10.5px] uppercase tracking-wide text-emerald-200/65 font-bold">
                      {lang === 'en' ? 'Hotline & Reservations' : 'Hotline đặt bàn & CSKH'}
                    </div>
                    <div className="text-amber-300 font-extrabold tracking-wide mt-0.5">{storeInfo.hotline}</div>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-[10.5px] uppercase tracking-wide text-emerald-200/65 font-bold">
                      {lang === 'en' ? 'Opening Hours' : 'Giờ phục vụ mỗi ngày'}
                    </div>
                    <div className="text-white font-semibold mt-0.5">{storeInfo.hours.split('(')[0].trim()}</div>
                    <div className="text-[11px] text-emerald-200/75 mt-0.5">
                      {lang === 'en' ? 'Morning' : 'Ca Sáng'}: {storeInfo.morningHours} • {lang === 'en' ? 'Evening' : 'Ca Tối'}: {storeInfo.eveningHours}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Column 4: Service Channels, Payments & Live Nguyễn Huệ Street Map */}
            <div className="lg:col-span-3 space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                {lang === 'en' ? 'Services & Location Map' : 'Dịch vụ & Bản đồ quán'}
              </h4>
              <div className="space-y-2.5 text-xs">
                <div className="flex flex-wrap gap-1.5">
                  {['Tiền mặt', 'VietQR', 'Voucher', 'Điểm tích lũy'].map((pm) => (
                    <span
                      key={pm}
                      className="px-2 py-0.5 rounded-lg bg-white/10 border border-white/12 text-[10.5px] font-bold text-white"
                    >
                      {pm}
                    </span>
                  ))}
                </div>

                {/* Interactive Pinned Map Card — Ghim tại Đường Nguyễn Huệ, Quận 1, TP. HCM */}
                <div className="rounded-2xl overflow-hidden border border-white/18 bg-[#0B3B24] shadow-lg group/map">
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      storeInfo.address || 'Đường Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh'
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="relative block h-[132px] w-full overflow-hidden bg-[#E8F2E9]"
                    title={`${storeInfo.brandName} – ${storeInfo.address}`}
                  >
                    <svg viewBox="0 0 320 140" className="w-full h-full object-cover group-hover/map:scale-105 transition-transform duration-500" preserveAspectRatio="xMidYMid slice">
                      {/* Heritage Map Base */}
                      <rect width="320" height="140" fill="#EFF5EE" />
                      {/* District 1 Blocks & Parks */}
                      <rect x="8" y="8" width="76" height="44" rx="5" fill="#DCE9DD" />
                      <rect x="114" y="8" width="60" height="44" rx="5" fill="#CFE4D2" />
                      <rect x="190" y="8" width="56" height="44" rx="5" fill="#DCE9DD" />
                      <rect x="8" y="72" width="76" height="58" rx="5" fill="#D8E7DA" />
                      <rect x="114" y="72" width="60" height="58" rx="5" fill="#DCE9DD" />
                      <rect x="190" y="72" width="44" height="58" rx="5" fill="#CFE4D2" />
                      {/* Saigon River (East) */}
                      <path d="M268 0 C252 45, 258 95, 240 140 L320 140 L320 0 Z" fill="#9ED2E6" />
                      <path d="M275 0 C261 45, 267 95, 250 140" stroke="#BAE0EE" strokeWidth="3" fill="none" opacity="0.8" />
                      {/* Major Roads: Lê Lợi, Tôn Đức Thắng, Đồng Khởi, Pasteur */}
                      <path d="M0 62 L262 62" stroke="#FFFFFF" strokeWidth="9" />
                      <path d="M262 0 C248 45, 252 95, 236 140" stroke="#F6D58E" strokeWidth="8" fill="none" />
                      <path d="M182 0 L182 140" stroke="#FFFFFF" strokeWidth="6" />
                      <path d="M26 0 L26 140" stroke="#FFFFFF" strokeWidth="5" />
                      {/* Phố đi bộ Nguyễn Huệ Boulevard (Highlighted Spine) */}
                      <path d="M99 0 L99 140" stroke="#FFFFFF" strokeWidth="16" />
                      <path d="M99 0 L99 140" stroke="#34D399" strokeWidth="5" strokeDasharray="7 5" opacity="0.7" />
                      {/* Crisp Street Labels */}
                      <text x="116" y="25" fill="#0B5B33" fontSize="8" fontWeight="800" fontFamily="sans-serif">Đ. NGUYỄN HUỆ</text>
                      <text x="116" y="35" fill="#3D6B52" fontSize="6.5" fontWeight="600" fontFamily="sans-serif">Phố đi bộ • Q.1</text>
                      <text x="12" y="59" fill="#466B58" fontSize="7" fontWeight="700" fontFamily="sans-serif">Đ. LÊ LỢI</text>
                      <text x="187" y="98" fill="#466B58" fontSize="6.5" fontWeight="700" fontFamily="sans-serif">ĐỒNG KHỞI</text>
                      <text x="268" y="68" fill="#134E6F" fontSize="7.5" fontWeight="800" fontFamily="sans-serif">Sông</text>
                      <text x="262" y="79" fill="#134E6F" fontSize="7.5" fontWeight="800" fontFamily="sans-serif">Sài Gòn</text>
                    </svg>

                    {/* Pulsing Location Pin right on Đường Nguyễn Huệ */}
                    <div className="absolute left-[31%] top-[48%] -translate-x-1/2 -translate-y-1/2 flex flex-col items-center">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#094D2B] text-white text-[11px] font-extrabold shadow-md border border-amber-300 whitespace-nowrap mb-1">
                        {storeInfo.brandName} • Q.1
                      </span>
                      <span className="relative flex items-center justify-center">
                        <span className="absolute w-6 h-6 rounded-full bg-red-500/35 animate-ping" />
                        <span className="relative w-4 h-4 rounded-full bg-[#DC2626] border-2 border-white shadow-md flex items-center justify-center">
                          <span className="w-1.5 h-1.5 rounded-full bg-white" />
                        </span>
                      </span>
                    </div>

                    {/* Subtle Corner Google Maps Badge */}
                    <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-white/92 backdrop-blur-xs text-[#0B5B33] text-[11px] font-extrabold shadow-xs border border-emerald-200/70">
                      Google Maps ↗
                    </span>
                  </a>
                  <div className="px-2.5 py-1.5 bg-[#042314]/95 border-t border-white/10 flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="inline-flex items-center gap-1 text-emerald-100 font-semibold truncate">
                      <MapPin className="w-3 h-3 text-amber-300 shrink-0" />
                      <span className="truncate">{storeInfo.address}</span>
                    </span>
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                        storeInfo.address || 'Đường Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh'
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-amber-300 hover:text-amber-200 font-extrabold whitespace-nowrap shrink-0 hover:underline"
                    >
                      {lang === 'en' ? 'Directions ↗' : 'Chỉ đường ↗'}
                    </a>
                  </div>
                </div>

                {/* Copyright Notice Directly Below Map — 2 Clean Lines */}
                <div className="pt-1 text-[11px] text-emerald-200/80 leading-snug space-y-0.5">
                  <div className="font-extrabold text-white">© 2026 {storeInfo.brandName}</div>
                  <div>
                    {lang === 'en'
                      ? 'Authentic Vietnamese Cuisine. All rights reserved.'
                      : 'Ẩm thực Việt – Trọn vị nhà. Bảo lưu mọi quyền.'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </footer>

      {/* Dish Detail & Recipe Modal */}
      {selectedDishModal && (
        <div
          onClick={() => setSelectedDishModal(null)}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bv-scale-in bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-[#E5DFD2]"
          >
            <div className="relative h-52">
              <img src={selectedDishModal.image_url} alt={selectedDishModal.name} className="w-full h-full object-cover" />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/55 to-transparent" />
              <button
                onClick={() => setSelectedDishModal(null)}
                className="absolute top-3 right-3 p-2 rounded-full bg-black/55 backdrop-blur-xs text-white hover:bg-black/80 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <span className="absolute bottom-3 left-3 px-3 py-1 rounded-full bg-[#0B5B33]/95 backdrop-blur-xs text-white text-xs font-bold shadow-sm">
                {categoryDisplay(selectedDishModal.category, lang)} • {regionDisplay(selectedDishModal.region, lang)}
              </span>
            </div>
            <div className="p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-extrabold text-[#123524]">{dishDisplayName(selectedDishModal, lang)}</h3>
                <span className="text-lg font-extrabold text-[#0B5B33] whitespace-nowrap tabular-nums">{formatVND(selectedDishModal.price)}</span>
              </div>
              <p className="text-xs text-gray-600 leading-relaxed">{dishDisplayDesc(selectedDishModal, lang)}</p>
              <div className="bg-[#FBF8F3] rounded-2xl p-3.5 border border-[#EAE4D7]">
                <div className="text-xs font-extrabold text-[#0B5B33] mb-2">
                  {lang === 'en' ? 'Fresh Ingredients:' : 'Thành phần nguyên liệu:'}
                </div>
                {(() => {
                  const rawNames =
                    selectedDishModal.recipes && selectedDishModal.recipes.length > 0
                      ? selectedDishModal.recipes.map((r) => String(r.ingredient_name || '').trim())
                      : String(selectedDishModal.recipe_summary || '')
                          .split(/\r?\n|•/)
                          .map((line) => line.split(':')[0].trim());
                  const ingredientNames = Array.from(new Set(rawNames.filter(Boolean)));
                  if (ingredientNames.length === 0) {
                    return (
                      <div className="text-xs text-gray-500">
                        {lang === 'en' ? 'Ingredients information is being updated.' : 'Đang cập nhật thông tin nguyên liệu.'}
                      </div>
                    );
                  }
                  return (
                    <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto">
                      {ingredientNames.map((name, idx) => (
                        <span
                          key={`${name}-${idx}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-emerald-200/80 text-xs font-medium text-[#1F3A2B] shadow-2xs"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-[#0E6B3C] shrink-0" />
                          <span>{name}</span>
                        </span>
                      ))}
                    </div>
                  );
                })()}
              </div>
              <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedDishModal;
                    setSelectedDishModal(null);
                    openDishReviewModal(target);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Star className="w-4 h-4 fill-amber-400 text-amber-500" />
                  <span>
                    {Number(selectedDishModal.review_count || 0) > 0
                      ? `${lang === 'en' ? 'Reviews' : 'Đánh giá'} (${Number(selectedDishModal.avg_rating).toFixed(1)}★ • ${selectedDishModal.review_count})`
                      : lang === 'en'
                      ? 'Rate this dish'
                      : 'Đánh giá món này'}
                  </span>
                </button>
                <button
                  onClick={() => {
                    addToCart(selectedDishModal.id);
                    setSelectedDishModal(null);
                  }}
                  className="bv-btn-primary px-5 py-2.5 rounded-xl text-white text-xs font-extrabold cursor-pointer"
                >
                  + {tKey(lang, 'addToCart')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Dish Star Rating & Reviews Modal */}
      {reviewDishModal && (() => {
        const summary = dishReviewsData.summary || {
          avg_rating: Number(reviewDishModal.avg_rating || 0),
          review_count: Number(reviewDishModal.review_count || 0),
          distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
        };
        const activeStar = reviewHover || reviewRating;
        const starLabels = {
          1: lang === 'en' ? 'Poor' : 'Chưa ngon',
          2: lang === 'en' ? 'Fair' : 'Tạm được',
          3: lang === 'en' ? 'Good' : 'Khá ổn',
          4: lang === 'en' ? 'Delicious' : 'Rất ngon',
          5: lang === 'en' ? 'Excellent!' : 'Xuất sắc!',
        };
        const quickTags = lang === 'en'
          ? ['Rich broth', 'Fresh ingredients', 'Generous portion', 'Great presentation', 'Fast service']
          : ['Nước dùng đậm đà', 'Nguyên liệu tươi ngon', 'Khẩu phần đầy đặn', 'Trình bày đẹp mắt', 'Lên món nhanh'];

        return (
          <div
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setReviewDishModal(null)}
          >
            <div
              className="bv-scale-in bg-white rounded-3xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-2xl border border-[#E5DFD2] space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#EAE4D7]">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={reviewDishModal.image_url}
                    alt={reviewDishModal.name}
                    className="w-14 h-14 rounded-2xl object-cover border border-amber-200 shadow-xs shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-amber-700 flex items-center gap-1">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                      <span>{lang === 'en' ? 'Dish Ratings & Reviews' : 'Đánh giá sao món ăn'}</span>
                    </div>
                    <h3 className="font-extrabold text-base text-[#123524] truncate">
                      {dishDisplayName(reviewDishModal, lang)}
                    </h3>
                    <div className="text-xs font-bold text-[#0B5B33] tabular-nums">
                      {formatVND(reviewDishModal.price)} • {regionDisplay(reviewDishModal.region, lang)}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setReviewDishModal(null)}
                  aria-label="Đóng"
                  className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Order Multi-Dish Switcher (if opened from My Orders) */}
              {reviewOrderDishes.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-gray-500 mr-0.5">
                    {lang === 'en' ? 'Dishes in order:' : 'Chọn món trong đơn:'}
                  </span>
                  {reviewOrderDishes.map((od) => {
                    const active = od.id === reviewDishModal.id;
                    return (
                      <button
                        key={od.id}
                        type="button"
                        onClick={() => {
                          setReviewDishModal(od);
                          setReviewRating(0);
                          setReviewHover(0);
                          setReviewComment('');
                          fetchReviewsForDish(od.id);
                        }}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#0B5B33] text-white border-[#0B5B33]'
                            : 'bg-[#FBF9F5] text-[#284534] border-[#E5DFD2] hover:bg-emerald-50'
                        }`}
                      >
                        {dishDisplayName(od, lang)}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Rating Summary + Distribution Bars */}
              <div className="rounded-2xl bg-[#FAF8F3] border border-[#EAE4D7] p-4 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                <div className="sm:col-span-5 text-center sm:border-r border-[#E6DFD1] sm:pr-3">
                  <div className="text-3xl font-extrabold text-[#123524] tabular-nums leading-none">
                    {summary.review_count > 0 ? Number(summary.avg_rating).toFixed(1) : '—'}
                    <span className="text-sm font-bold text-gray-400"> / 5</span>
                  </div>
                  <div className="flex items-center justify-center gap-0.5 my-1.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`w-4 h-4 ${
                          s <= Math.round(summary.avg_rating || 0)
                            ? 'fill-amber-400 text-amber-500'
                            : 'text-gray-300'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="text-[11px] font-semibold text-gray-500">
                    {summary.review_count > 0
                      ? `${summary.review_count} ${lang === 'en' ? 'customer reviews' : 'lượt đánh giá'}`
                      : lang === 'en'
                      ? 'Be the first to rate!'
                      : 'Hãy là người đánh giá đầu tiên!'}
                  </div>
                </div>

                <div className="sm:col-span-7 space-y-1.5 text-[11px]">
                  {[5, 4, 3, 2, 1].map((starNum) => {
                    const cnt = Number(summary.distribution?.[starNum] || 0);
                    const pct = summary.review_count > 0 ? Math.round((cnt / summary.review_count) * 100) : 0;
                    return (
                      <div key={starNum} className="flex items-center gap-2">
                        <span className="w-7 font-bold text-gray-600 tabular-nums">{starNum} ★</span>
                        <div className="flex-1 h-2 rounded-full bg-gray-200/80 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-amber-400 to-amber-500 transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="w-6 text-right font-semibold text-gray-500 tabular-nums">{cnt}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Rate This Dish Form */}
              <form onSubmit={handleSubmitDishReview} className="rounded-2xl border border-emerald-200/80 bg-[#F4FBF7] p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-extrabold text-[#123524]">
                    {lang === 'en' ? 'Your rating for this dish:' : 'Đánh giá của bạn về món này:'}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-bold text-[11px] ${
                      activeStar > 0
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-white border border-[#D4DDD7] text-gray-500'
                    }`}
                  >
                    {activeStar > 0
                      ? `${activeStar}★ • ${starLabels[activeStar]}`
                      : lang === 'en'
                      ? 'Tap stars to rate'
                      : 'Chạm vào sao để chấm điểm'}
                  </span>
                </div>

                {/* Display Name + Neutral Interactive Star Rating Bar */}
                <div className="grid sm:grid-cols-2 gap-2.5 items-center">
                  <input
                    type="text"
                    value={reviewAuthorName}
                    onChange={(e) => setReviewAuthorName(e.target.value)}
                    placeholder={lang === 'en' ? 'Your name (optional)' : 'Tên hiển thị (tùy chọn)'}
                    className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white font-semibold text-[#143623] focus:outline-none focus:border-[#0E6B3C]"
                  />

                  <div
                    className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border border-[#D4DDD7] bg-white"
                    onMouseLeave={() => setReviewHover(0)}
                  >
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <button
                          key={s}
                          type="button"
                          aria-label={`${s} sao`}
                          onMouseEnter={() => setReviewHover(s)}
                          onClick={() => setReviewRating(s)}
                          className="p-0.5 transition-transform hover:scale-115 cursor-pointer"
                        >
                          <Star
                            className={`w-5 h-5 transition-colors ${
                              s <= activeStar ? 'fill-amber-400 text-amber-500' : 'text-gray-300'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                    <span className="text-[11px] font-bold text-[#486353] whitespace-nowrap">
                      {activeStar > 0 ? `${activeStar}/5 ★` : lang === 'en' ? 'Rate' : 'Chọn sao'}
                    </span>
                  </div>
                </div>

                {/* Quick Review Tags */}
                <div className="flex flex-wrap gap-1.5">
                  {quickTags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() =>
                        setReviewComment((prev) =>
                          prev.includes(tag) ? prev : prev ? `${prev}, ${tag.toLowerCase()}` : tag
                        )
                      }
                      className="px-2.5 py-1 rounded-full bg-white hover:bg-emerald-50 border border-emerald-200 text-[#0B5B33] text-[10.5px] font-bold cursor-pointer transition-colors"
                    >
                      + {tag}
                    </button>
                  ))}
                </div>

                <textarea
                  rows={2}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder={
                    lang === 'en'
                      ? 'Share your thoughts about taste, freshness, portion...'
                      : 'Chia sẻ cảm nhận về hương vị, độ tươi ngon, khẩu phần món ăn...'
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white text-[#143623] focus:outline-none focus:border-[#0E6B3C]"
                />

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submittingReview || reviewRating < 1}
                    className="bv-btn-primary px-5 py-2 rounded-xl text-white font-extrabold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Star className={`w-3.5 h-3.5 ${reviewRating > 0 ? 'fill-amber-300 text-amber-300' : 'text-white/80'}`} />
                    <span>
                      {submittingReview
                        ? lang === 'en'
                          ? 'Submitting...'
                          : 'Đang gửi...'
                        : reviewRating > 0
                        ? lang === 'en'
                          ? `Submit Review (${reviewRating}★)`
                          : `Gửi đánh giá (${reviewRating}★)`
                        : lang === 'en'
                        ? 'Select stars to submit'
                        : 'Chọn số sao để gửi'}
                    </span>
                  </button>
                </div>
              </form>

              {/* Customer Reviews Feed */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <h4 className="font-extrabold text-[#123524]">
                    {lang === 'en' ? 'Customer Reviews' : 'Nhận xét từ khách hàng'} ({dishReviewsData.reviews.length})
                  </h4>
                  {loadingDishReviews && <span className="text-gray-400">Đang tải...</span>}
                </div>

                {dishReviewsData.reviews.length === 0 ? (
                  <div className="py-6 text-center rounded-2xl bg-[#FBF9F5] border border-dashed border-[#DFD8CA] text-xs text-gray-500">
                    {lang === 'en'
                      ? 'No reviews yet. Be the first to rate this dish!'
                      : 'Chưa có nhận xét nào cho món này. Hãy gửi đánh giá đầu tiên nhé!'}
                  </div>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-0.5">
                    {dishReviewsData.reviews.map((rv) => (
                      <div
                        key={rv.id}
                        className="p-3 rounded-2xl bg-[#FBF9F5] border border-[#EAE4D7] text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-6 h-6 rounded-full bg-emerald-100 text-[#0B5B33] font-extrabold text-[11px] flex items-center justify-center shrink-0">
                              {(rv.customer_name || 'K').trim().charAt(0).toUpperCase()}
                            </span>
                            <span className="font-extrabold text-[#143623] truncate">{rv.customer_name}</span>
                            {rv.customer_id && (
                              <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold shrink-0">
                                Thành viên
                              </span>
                            )}
                          </div>
                          <span className="text-[10.5px] text-gray-400 tabular-nums shrink-0">{rv.created_at?.slice(0, 16)}</span>
                        </div>
                        <div className="flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Star
                              key={s}
                              className={`w-3.5 h-3.5 ${
                                s <= Number(rv.rating || 5) ? 'fill-amber-400 text-amber-500' : 'text-gray-200'
                              }`}
                            />
                          ))}
                        </div>
                        {rv.comment && (
                          <p className="text-[#344E40] leading-relaxed">{rv.comment}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Customer Feedback to Owner Modal */}
      {showFeedbackModal && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowFeedbackModal(false)}
        >
          <div
            className="bv-scale-in bg-white rounded-3xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-2xl border border-[#E5DFD2] space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#EAE4D7]">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-[#0B5B33] flex items-center justify-center shrink-0">
                  <MessageSquarePlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-[#123524]">
                    {lang === 'en' ? 'Send Feedback' : 'Góp ý kiến trực tiếp'}
                  </h3>
                  <p className="text-[11.5px] text-[#556B5E] mt-0.5">
                    {lang === 'en'
                      ? 'Your feedback helps Bếp Việt serve you better every day.'
                      : 'Ý kiến của quý khách giúp Bếp Việt nâng cao chất lượng phục vụ mỗi ngày.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowFeedbackModal(false)}
                aria-label="Đóng"
                className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <FeedbackWorkspace
              senderRole="CUSTOMER"
              senderId={activeCustomerId || 'GUEST'}
              senderName={
                customerDetail?.customer
                  ? `${customerDetail.customer.name} (${customerDetail.customer.id})`
                  : 'Khách vãng lai'
              }
              showToast={showToast}
              compact
            />
          </div>
        </div>
      )}

      {/* Call Staff Support Modal */}
      {showCallModal && (
        <div
          onClick={() => setShowCallModal(false)}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bv-scale-in bg-white rounded-3xl max-w-md w-full max-h-[90vh] overflow-y-auto p-5 shadow-2xl border border-[#E5DFD2] space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base text-[#123524] flex items-center gap-2">
                <BellRing className="w-5 h-5 text-[#0E6B3C]" />
                {tKey(lang, 'callStaffSupport')} ({tableId})
              </h3>
              <button onClick={() => setShowCallModal(false)} className="p-1 text-gray-400 hover:text-black transition cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {[
                'Xin thêm dụng cụ (chén, đũa, khăn giấy)',
                'Gọi thêm trà đá / nước chấm',
                'Hỏi tư vấn món ăn / ghi chú đặc biệt',
                'Yêu cầu thanh toán tại bàn (Tiền mặt / QR)',
              ].map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setCallReason(opt)}
                  className={`w-full text-left p-2.5 rounded-xl border font-semibold transition-all cursor-pointer ${
                    callReason === opt ? 'bg-emerald-50 border-[#0E6B3C] text-[#0B5B33] shadow-2xs' : 'border-gray-200 hover:bg-gray-50 text-gray-700'
                  }`}
                >
                  {opt}
                </button>
              ))}
              <input
                type="text"
                value={callReason}
                onChange={(e) => setCallReason(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs focus:outline-none focus:border-[#0E6B3C]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowCallModal(false)} className="px-4 py-2 rounded-xl border border-gray-200 hover:bg-gray-50 text-xs font-semibold transition cursor-pointer">
                {lang === 'en' ? 'Cancel' : 'Hủy'}
              </button>
              <button onClick={handleSendStaffCall} className="bv-btn-primary px-5 py-2 rounded-xl text-white text-xs font-extrabold cursor-pointer">
                {lang === 'en' ? 'Send Request' : 'Gửi chuông gọi Nhân viên'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
