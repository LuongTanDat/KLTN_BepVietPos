import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  EyeOff,
  MessageSquarePlus,
  Send,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import { apiDelete, apiGet, apiPost } from '../lib/api';

const ROLE_PRESETS = {
  MANAGER: {
    subtitle: 'Gửi ý kiến đóng góp, phản ánh vận hành hoặc sáng kiến cải tiến trực tiếp về Chủ quán.',
    categories: ['Vận hành & Quy trình', 'Nhân sự & Lịch ca', 'Thực đơn & Kho', 'Trải nghiệm khách hàng', 'Khác'],
    templates: [
      {
        label: 'Cải tiến vận hành giờ cao điểm',
        category: 'Vận hành & Quy trình',
        title: 'Góp ý tối ưu luồng điều phối bàn giờ cao điểm',
        content: 'Đề xuất bổ sung quy trình phân khu trực cố định cho 20 bàn trong nhà & sân vườn vào tối Thứ 6 – Chủ nhật để giảm thời gian chờ gọi món.',
      },
      {
        label: 'Nâng cấp trải nghiệm khách',
        category: 'Trải nghiệm khách hàng',
        title: 'Góp ý bổ sung góc trà đá miễn phí khi khách chờ bàn',
        content: 'Khung giờ 12h00–13h00 khách chờ bàn khá đông, phục vụ trà đá lá dứa miễn phí sẽ tăng thiện cảm rõ rệt.',
      },
    ],
  },
  STAFF: {
    subtitle: 'Chia sẻ khó khăn trong ca phục vụ hoặc đề xuất cải thiện trực tiếp đến Chủ quán.',
    categories: ['Dịch vụ & Phục vụ', 'Môi trường làm việc', 'Thiết bị & Dụng cụ', 'Lịch ca & Hỗ trợ', 'Khác'],
    templates: [
      {
        label: 'Bổ sung dụng cụ bàn ăn',
        category: 'Thiết bị & Dụng cụ',
        title: 'Góp ý bổ sung thêm khay bưng món & hũ gia vị cho khu Sân vườn',
        content: 'Khu vực sân vườn buổi tối có nhiều bàn nhóm 6–8 khách, bổ sung thêm khay và bộ gia vị sẽ giúp phục vụ nhanh hơn.',
      },
      {
        label: 'Hỗ trợ ca cao điểm',
        category: 'Lịch ca & Hỗ trợ',
        title: 'Góp ý bố trí thêm 1 bạn chạy bàn vào tối Thứ 7',
        content: 'Lượng đơn đặt tại bàn và mang đi dồn nhiều từ 18h30 đến 20h30, cần thêm nhân lực hỗ trợ dọn bàn nhanh.',
      },
    ],
  },
  KITCHEN: {
    subtitle: 'Phản ánh chất lượng nguyên liệu, thiết bị bếp hoặc góp ý quy trình chế biến gửi Chủ quán.',
    categories: ['Nguyên liệu & Định lượng', 'Thiết bị Bếp & KDS', 'Vận hành & Quy trình', 'Môi trường làm việc', 'Khác'],
    templates: [
      {
        label: 'Chất lượng nguyên liệu đầu vào',
        category: 'Nguyên liệu & Định lượng',
        title: 'Góp ý kiểm soát độ tươi rau thơm & thịt bò giao ca sáng',
        content: 'Đề nghị nhà cung cấp giao nguyên liệu tươi trước 06h30 mỗi sáng để bếp sơ chế và ninh nước dùng đúng chuẩn vị.',
      },
      {
        label: 'Bảo trì thiết bị khu Bếp',
        category: 'Thiết bị Bếp & KDS',
        title: 'Góp ý vệ sinh định kỳ hệ thống hút mùi khu bếp nóng',
        content: 'Đề xuất lên lịch bảo dưỡng quạt hút mùi hàng tháng giúp khu vực bếp thoáng mát và đảm bảo an toàn vệ sinh.',
      },
    ],
  },
  CASHIER: {
    subtitle: 'Góp ý về quy trình thu ngân, thiết bị thanh toán VietQR, in hóa đơn hoặc quỹ ca gửi Chủ quán.',
    categories: ['Thiết bị & Thanh toán', 'Quy trình chốt ca', 'Khuyến mãi & Voucher', 'Môi trường làm việc', 'Khác'],
    templates: [
      {
        label: 'Tối ưu quầy thanh toán QR',
        category: 'Thiết bị & Thanh toán',
        title: 'Góp ý đặt thêm bảng mica VietQR rõ nét tại quầy thu ngân',
        content: 'Hơn 50% khách chọn quét VietQR, bổ sung thêm 1 bảng mã QR lớn sẽ giúp khách thanh toán nhanh hơn giờ cao điểm.',
      },
      {
        label: 'Chuẩn bị tiền lẻ đầu ca',
        category: 'Quy trình chốt ca',
        title: 'Góp ý tăng cơ cấu mệnh giá tiền lẻ 10k – 20k đầu ca sáng',
        content: 'Buổi sáng khách ăn phở hay thanh toán tiền mặt mệnh giá lớn, cần chuẩn bị thêm tiền lẻ để thối nhanh cho khách.',
      },
    ],
  },
  SUPPORT: {
    subtitle: 'Góp ý về an ninh bãi xe, dụng cụ vệ sinh – rửa chén, lịch phân ca hoặc hỗ trợ vận hành gửi Chủ quán.',
    categories: ['An ninh & Bãi xe', 'Vệ sinh & Dụng cụ rửa chén', 'Lịch ca & Chấm công', 'Phúc lợi & Môi trường', 'Khác'],
    templates: [
      {
        label: 'Bổ sung vật tư vệ sinh & rửa chén',
        category: 'Vệ sinh & Dụng cụ rửa chén',
        title: 'Góp ý bổ sung thêm rổ úp chén & nước rửa chén công nghiệp',
        content: 'Giờ cao điểm tối cuối tuần lượng chén đĩa quay vòng nhanh, cần bổ sung thêm 2 kệ úp chén và găng tay chống trượt.',
      },
      {
        label: 'Tối ưu đèn & biển chỉ dẫn bãi xe',
        category: 'An ninh & Bãi xe',
        title: 'Góp ý lắp thêm đèn chiếu sáng lối ra bãi xe buổi tối',
        content: 'Đề xuất bổ sung đèn LED cảm biến khu vực cổng vào để khách dắt xe an toàn và thuận tiện hơn sau 19h00.',
      },
    ],
  },
  CUSTOMER: {
    subtitle: 'Mọi góp ý của quý khách về món ăn, phục vụ và không gian đều được Bếp Việt trân trọng ghi nhận.',
    categories: ['Chất lượng món ăn', 'Dịch vụ & Phục vụ', 'Không gian quán', 'Giá cả & Khuyến mãi', 'Khác'],
    templates: [
      {
        label: 'Khen món ngon & phục vụ tốt',
        category: 'Chất lượng món ăn',
        title: 'Món ăn đậm vị truyền thống, nhân viên thân thiện',
        content: 'Mình rất thích hương vị nước dùng Phở bò và các món khai vị tại Bếp Việt. Nhân viên phục vụ nhanh và nhiệt tình!',
      },
      {
        label: 'Góp ý thêm món / combo mới',
        category: 'Giá cả & Khuyến mãi',
        title: 'Mong quán bổ sung thêm combo gia đình 4 người cuối tuần',
        content: 'Cuối tuần nhà mình hay đi 4–5 người, nếu có thêm set combo gia đình kèm tráng miệng sẽ rất tiện lợi.',
      },
    ],
  },
};

export default function FeedbackWorkspace({
  senderRole = 'STAFF',
  senderId = '',
  senderName = '',
  showToast,
  compact = false,
  onSubmitted,
}) {
  const preset = ROLE_PRESETS[senderRole] || ROLE_PRESETS.STAFF;
  const [category, setCategory] = useState(preset.categories[0]);
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [myFeedback, setMyFeedback] = useState([]);
  const [loading, setLoading] = useState(false);

  const loadMyFeedback = async () => {
    setLoading(true);
    try {
      const q = senderId
        ? `/api/feedback?sender_role=${encodeURIComponent(senderRole)}&sender_id=${encodeURIComponent(senderId)}`
        : `/api/feedback?sender_role=${encodeURIComponent(senderRole)}`;
      const res = await apiGet(q);
      setMyFeedback(res.feedback || []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setCategory(preset.categories[0]);
    loadMyFeedback();
  }, [senderRole, senderId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      showToast && showToast('Vui lòng nhập đầy đủ tiêu đề và nội dung góp ý!', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await apiPost('/api/feedback', {
        sender_role: senderRole,
        sender_id: senderId,
        sender_name: senderName,
        is_anonymous: isAnonymous,
        category,
        rating,
        title: title.trim(),
        content: content.trim(),
      });
      setTitle('');
      setContent('');
      setRating(5);
      setIsAnonymous(false);
      await loadMyFeedback();
      showToast &&
        showToast(
          senderRole === 'CUSTOMER'
            ? 'Đã gửi góp ý kiến thành công! Cảm ơn đóng góp của quý khách.'
            : 'Đã gửi góp ý trực tiếp đến Chủ quán thành công!'
        );
      onSubmitted && onSubmitted();
    } catch (err) {
      showToast && showToast(err.message || 'Không thể gửi góp ý', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await apiDelete(`/api/feedback/${id}`);
      await loadMyFeedback();
      showToast && showToast('Đã thu hồi góp ý.');
    } catch (err) {
      showToast && showToast(err.message || 'Lỗi thu hồi góp ý', 'error');
    }
  };

  return (
    <div className={compact ? 'space-y-4' : 'grid grid-cols-1 xl:grid-cols-12 gap-5 items-start'}>
      {/* Form Gửi Góp Ý */}
      <div className={compact ? 'space-y-3.5' : 'xl:col-span-5 bv-card rounded-3xl p-5 space-y-4'}>
        {!compact && (
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-[#0B5B33] flex items-center justify-center shrink-0">
              <MessageSquarePlus className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="font-extrabold text-base text-[#123524]">Gửi góp ý trực tiếp</h2>
              <p className="text-xs text-[#556B5E] mt-0.5">{preset.subtitle}</p>
            </div>
          </div>
        )}

        {/* Quick Templates */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-[#486353] inline-flex items-center gap-1 mr-0.5">
            <Sparkles className="w-3 h-3 text-amber-500" /> Gợi ý nhanh:
          </span>
          {preset.templates.map((tpl) => (
            <button
              key={tpl.label}
              type="button"
              onClick={() => {
                setCategory(tpl.category);
                setTitle(tpl.title);
                setContent(tpl.content);
              }}
              className="px-2.5 py-1 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#0B5B33] text-[11px] font-bold transition-colors cursor-pointer"
            >
              + {tpl.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-[#486353] mb-1">Chủ đề góp ý</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white font-semibold text-[#143623] focus:outline-none focus:border-[#0E6B3C]"
              >
                {preset.categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-[#486353] mb-1">Mức độ hài lòng ({rating}/5 ★)</label>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#D4DDD7] bg-[#FBF9F5]">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    aria-label={`${star} sao`}
                    onClick={() => setRating(star)}
                    className="p-0.5 transition-transform hover:scale-110 cursor-pointer"
                  >
                    <Star
                      className={`w-4.5 h-4.5 ${
                        star <= rating ? 'text-amber-400 fill-amber-400' : 'text-gray-300'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block font-bold text-[#486353] mb-1">Tiêu đề góp ý *</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Góp ý cải thiện tốc độ ra món hoặc chất lượng phục vụ..."
              className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white font-semibold text-[#143623] focus:outline-none focus:border-[#0E6B3C]"
              required
            />
          </div>

          <div>
            <label className="block font-bold text-[#486353] mb-1">Nội dung chi tiết *</label>
            <textarea
              rows={compact ? 3 : 4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Mô tả rõ ý kiến đóng góp, tình huống thực tế hoặc đề xuất giải pháp của bạn..."
              className="w-full px-3 py-2 rounded-xl border border-[#D4DDD7] bg-white text-[#143623] focus:outline-none focus:border-[#0E6B3C]"
              required
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <label className="inline-flex items-center gap-2 text-[11.5px] font-semibold text-[#486353] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isAnonymous}
                onChange={(e) => setIsAnonymous(e.target.checked)}
                className="w-4 h-4 accent-[#0B5B33] cursor-pointer"
              />
              <EyeOff className="w-3.5 h-3.5 text-gray-500" />
              <span>Gửi ẩn danh (không hiển thị tên)</span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="bv-btn-primary px-5 py-2.5 rounded-xl text-white font-extrabold text-xs inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{submitting ? 'Đang gửi...' : 'Gửi góp ý kiến'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Lịch sử góp ý đã gửi & Phản hồi từ Chủ quán */}
      <div className={compact ? 'border-t border-[#EAE4D7] pt-3.5 space-y-2.5' : 'xl:col-span-7 bv-card rounded-3xl p-5 space-y-3'}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-extrabold text-sm sm:text-base text-[#123524] flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#0E6B3C]" />
            <span>Góp ý đã gửi ({myFeedback.length})</span>
          </h3>
          {loading && <span className="text-[11px] text-gray-400">Đang tải...</span>}
        </div>

        {myFeedback.length === 0 ? (
          <div className="p-6 text-center rounded-2xl bg-[#FBF9F5] border border-dashed border-[#DFD8CA] text-xs text-gray-500">
            Bạn chưa gửi góp ý nào. Hãy chia sẻ ý kiến đầu tiên để Bếp Việt lắng nghe và cải thiện!
          </div>
        ) : (
          <div className={`space-y-2.5 overflow-y-auto pr-0.5 ${compact ? 'max-h-52' : 'max-h-[540px]'}`}>
            {myFeedback.map((fb) => (
              <div
                key={fb.id}
                className="p-3.5 rounded-2xl bg-[#FBF9F5] border border-[#E6E0D3] hover:bg-white transition-colors text-xs space-y-2"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono text-[10.5px] font-bold text-[#0B5B33]">#{fb.id}</span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[#0B5B33] text-[11px] font-bold">
                        {fb.category}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-amber-500 font-bold text-[10.5px]">
                        {fb.rating}★
                      </span>
                    </div>
                    <div className="font-extrabold text-[13px] text-[#123524] mt-1">{fb.title}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold whitespace-nowrap ${
                        fb.status === 'Đã phản hồi'
                          ? 'bg-emerald-100 text-emerald-800'
                          : fb.status === 'Đã tiếp nhận'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {fb.status}
                    </span>
                    {fb.status === 'Chờ Chủ quán xem' && (
                      <button
                        type="button"
                        onClick={() => handleDelete(fb.id)}
                        title="Thu hồi góp ý"
                        className="p-1 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-gray-700 leading-relaxed">{fb.content}</p>
                <div className="text-[10.5px] text-gray-400">
                  Gửi bởi: <strong className="text-gray-600">{fb.sender_name}</strong> • {fb.created_at}
                </div>

                {fb.owner_reply && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200/80 text-[#0B4627] space-y-0.5">
                    <div className="font-extrabold text-[11px] flex items-center gap-1 text-[#0B5B33]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Phản hồi từ Chủ quán {fb.replied_at ? `• ${fb.replied_at}` : ''}</span>
                    </div>
                    <p className="text-xs leading-relaxed">{fb.owner_reply}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
