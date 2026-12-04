"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type Ward = { code: string; name: string };
type Province = { code: number; name: string };
type WardDataRow = { ma_xa: string; ten: string };
type DataEnvelope<T> = { dong: T[] };

// Official province codes/names effective 2025-07-01; corrects stale division labels some mirrors return.
const OFFICIAL_PROVINCES: Province[] = [
  {code:1,name:"Thành phố Hà Nội"},{code:4,name:"Tỉnh Cao Bằng"},{code:8,name:"Tỉnh Tuyên Quang"},{code:11,name:"Tỉnh Điện Biên"},{code:12,name:"Tỉnh Lai Châu"},{code:14,name:"Tỉnh Sơn La"},{code:15,name:"Tỉnh Lào Cai"},{code:19,name:"Tỉnh Thái Nguyên"},{code:20,name:"Tỉnh Lạng Sơn"},{code:22,name:"Thành phố Quảng Ninh"},{code:24,name:"Thành phố Bắc Ninh"},{code:25,name:"Tỉnh Phú Thọ"},{code:31,name:"Thành phố Hải Phòng"},{code:33,name:"Tỉnh Hưng Yên"},{code:37,name:"Tỉnh Ninh Bình"},{code:38,name:"Tỉnh Thanh Hóa"},{code:40,name:"Tỉnh Nghệ An"},{code:42,name:"Tỉnh Hà Tĩnh"},{code:44,name:"Tỉnh Quảng Trị"},{code:46,name:"Thành phố Huế"},{code:48,name:"Thành phố Đà Nẵng"},{code:51,name:"Tỉnh Quảng Ngãi"},{code:52,name:"Tỉnh Gia Lai"},{code:56,name:"Tỉnh Khánh Hòa"},{code:66,name:"Tỉnh Đắk Lắk"},{code:68,name:"Tỉnh Lâm Đồng"},{code:75,name:"Thành phố Đồng Nai"},{code:79,name:"Thành phố Hồ Chí Minh"},{code:80,name:"Tỉnh Tây Ninh"},{code:82,name:"Tỉnh Đồng Tháp"},{code:86,name:"Tỉnh Vĩnh Long"},{code:91,name:"Tỉnh An Giang"},{code:92,name:"Thành phố Cần Thơ"},{code:96,name:"Tỉnh Cà Mau"},
];

/** Searchable selector backed by the 2025 two-level administrative dataset. */
export function AddressFields({ provinceName = "", wardName = "", provinceCode = "", wardCode = "", prefix = "address", required = true }: {
  provinceName?: string; wardName?: string; provinceCode?: string; wardCode?: string; prefix?: string; required?: boolean;
}) {
  const [provinces] = useState<Province[]>(OFFICIAL_PROVINCES);
  const [wards, setWards] = useState<Ward[]>([]);
  const [province, setProvince] = useState(provinceName);
  const [ward, setWard] = useState(wardName);
  const [selectedProvinceCode, setSelectedProvinceCode] = useState(provinceCode);
  const [selectedWardCode, setSelectedWardCode] = useState(wardCode);
  const [retry, setRetry] = useState(0);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const provinceTouchedRef = useRef(false);
  const wardTouchedRef = useRef(false);

  // Sync async prefilled profile address without overwriting manual user edits.
  useEffect(() => {
    if (!provinceTouchedRef.current && provinceName && !province.trim()) {
      setProvince(provinceName);
      if (provinceCode) setSelectedProvinceCode(provinceCode);
    }
  }, [provinceName, provinceCode, province]);

  useEffect(() => {
    if (!wardTouchedRef.current && wardName && !ward.trim()) {
      setWard(wardName);
      if (wardCode) setSelectedWardCode(wardCode);
    }
  }, [wardName, wardCode, ward]);

  const provinceId = useMemo(() => provinces.find((item) => item.name.toLocaleLowerCase("vi") === province.trim().toLocaleLowerCase("vi"))?.code, [province, provinces]);
  useEffect(() => {
    if (!provinceId) { setWards([]); setSelectedProvinceCode(""); setSelectedWardCode(""); setStatus(""); return; }
    const controller = new AbortController();
    setSelectedProvinceCode(String(provinceId).padStart(2,"0"));
    setStatus("Đang tải phường/xã…");
    const slug = provinceId === 79 ? "ho-chi-minh" : OFFICIAL_PROVINCES.find((item) => item.code === provinceId)?.name.replace(/^(Tỉnh|Thành phố)\s+/u, "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/đ/g, "d").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") ?? "";
    fetch(`https://diachiviet.com/api/v1/xa/${slug}.json`, { signal: controller.signal })
      .then(async (response) => { if (!response.ok) throw new Error(); return response.json() as Promise<DataEnvelope<WardDataRow>>; })
      .then((data) => { if (controller.signal.aborted) return; const rows=(data.dong ?? []).map((row) => ({ code: row.ma_xa, name: row.ten })); if(!rows.length) throw new Error(); setWards(rows); try { localStorage.setItem(`toyverse-address-wards-${provinceId}`,JSON.stringify(rows)); } catch {} setStatus(""); setError(""); })
      .catch(() => { if (controller.signal.aborted) return; try { const cached=localStorage.getItem(`toyverse-address-wards-${provinceId}`); if(cached){ setWards(JSON.parse(cached) as Ward[]); setStatus(""); setError(""); return; } } catch {} setWards([]); setStatus(""); setError("Chưa tải được danh sách phường/xã. Bạn vẫn có thể nhập trực tiếp."); });
    return () => controller.abort();
  }, [provinceId, retry]);
  const wardId = useMemo(() => wards.find((item) => item.name.toLocaleLowerCase("vi") === ward.trim().toLocaleLowerCase("vi"))?.code, [ward, wards]);
  useEffect(() => {
    if (wardId) {
      setSelectedWardCode(String(wardId));
    } else if (wards.length > 0 || wardTouchedRef.current || !ward.trim()) {
      setSelectedWardCode("");
    } else if (wardCode && ward.trim() === wardName.trim()) {
      setSelectedWardCode(wardCode);
    }
  }, [wardId, wards.length, ward, wardCode, wardName]);

  return <div className="address-fields">
    <label>Tỉnh / thành{required ? " *" : ""}<input list={`${prefix}-provinces`} name="provinceName" autoComplete="address-level1" value={province} onChange={(event) => { provinceTouchedRef.current = true; wardTouchedRef.current = true; setProvince(event.target.value); setWard(""); setSelectedWardCode(""); }} required={required} /><datalist id={`${prefix}-provinces`}>{provinces.map((item) => <option key={item.code} value={item.name} />)}</datalist></label>
    <input type="hidden" name="provinceCode" value={selectedProvinceCode} />
    <label>Phường / xã{required ? " *" : ""}<input list={`${prefix}-wards`} name="wardName" autoComplete="address-level2" value={ward} onChange={(event) => { wardTouchedRef.current = true; setWard(event.target.value); }} required={required} /><datalist id={`${prefix}-wards`}>{wards.map((item) => <option key={item.code} value={item.name} />)}</datalist></label>
    <input type="hidden" name="wardCode" value={selectedWardCode} />
    {status && <p className="address-fields__status" role="status">{status}</p>}{error && <p className="address-fields__error" role="note">{error} <button type="button" className="inline-retry" onClick={() => setRetry((value) => value + 1)}>Thử tải lại</button></p>}
  </div>;
}
