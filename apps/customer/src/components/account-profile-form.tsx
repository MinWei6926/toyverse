"use client";

import { FormEvent, useState } from "react";
import { clearCustomerSessionCache, type CustomerSessionUser, getStoreApiBase } from "../lib/store-api";
import { AddressFields } from "./address-fields";

export type CustomerAccountProfile = CustomerSessionUser;

interface AccountProfileFormProps {
  profile: CustomerAccountProfile;
  onUpdated: (next: CustomerAccountProfile) => void;
  prefix?: string;
  standalone?: boolean;
}

export function AccountProfileForm({
  profile,
  onUpdated,
  prefix = "account-profile",
  standalone = false,
}: AccountProfileFormProps) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const apiBase = getStoreApiBase();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!apiBase) {
      setError("Dịch vụ tài khoản tạm thời gián đoạn. Vui lòng thử lại sau.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    const fields = new FormData(event.currentTarget);
    try {
      const response = await fetch(`${apiBase}/api/store/auth/me`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(fields)),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body?.error?.message ?? "Không lưu được hồ sơ.");
      clearCustomerSessionCache();
      onUpdated(body.user as CustomerAccountProfile);
      if (typeof window !== "undefined" && typeof body?.user?.name === "string") {
        window.dispatchEvent(new CustomEvent("toyverse-customer-profile-updated", { detail: { name: body.user.name } }));
      }
      setEditing(false);
      setNotice("Hồ sơ đã được cập nhật và tự động đồng bộ cho phiếu mua hàng.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không lưu được hồ sơ.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className={standalone ? "account-profile-card account-profile-card--standalone" : "account-profile-card"}
      aria-labelledby={`${prefix}-heading`}
    >
      <div className="account-profile-card__head">
        <div>
          <h2 id={`${prefix}-heading`}>Thông tin cá nhân</h2>
          <p>Hồ sơ liên hệ và địa chỉ giao hàng mặc định, tự động điền vào phiếu mua hàng khi đặt đơn.</p>
        </div>
        <span className={editing ? "account-profile-card__mode is-editing" : "account-profile-card__mode"}>
          {editing ? "Đang chỉnh sửa" : "Thông tin hiện tại"}
        </span>
      </div>

      {editing ? (
        <form className="account-profile-form" onSubmit={submit}>
          <div className="account-profile-form__grid">
            <label>
              Họ và tên *
              <input
                name="name"
                defaultValue={profile.name}
                autoComplete="name"
                required
                minLength={2}
                maxLength={100}
              />
            </label>
            <label>
              Số điện thoại *
              <input
                name="phone"
                defaultValue={profile.phone ?? ""}
                autoComplete="tel"
                inputMode="tel"
                required
                pattern="[0-9+() .-]{9,20}"
              />
            </label>
            <label>
              Email
              <input value={profile.email} readOnly disabled />
            </label>
            <label>
              Tên đăng nhập
              <input value={profile.username ?? ""} placeholder="—" readOnly disabled />
            </label>
            <AddressFields
              prefix={prefix}
              provinceName={profile.address?.provinceName ?? ""}
              provinceCode={profile.address?.provinceCode ?? ""}
              wardName={profile.address?.wardName ?? ""}
              wardCode={profile.address?.wardCode ?? ""}
              required
            />
            <label className="field-wide">
              Số nhà, tên đường (Địa chỉ nhận hàng) *
              <input
                name="streetAddress"
                defaultValue={profile.address?.streetAddress ?? ""}
                autoComplete="street-address"
                required
              />
            </label>
          </div>

          {error && <p className="form-alert" role="alert">{error}</p>}

          <div className="account-profile-form__actions">
            <button className="button button--primary" type="submit" disabled={busy}>
              {busy ? "Đang lưu…" : "Lưu thay đổi"}
            </button>
            <button
              className="button button--secondary"
              type="button"
              disabled={busy}
              onClick={() => {
                setEditing(false);
                setError("");
              }}
            >
              Hủy
            </button>
          </div>
        </form>
      ) : (
        <div className="account-profile-form account-profile-form--readonly">
          <div className="account-profile-form__grid">
            <label>
              Họ và tên *
              <input value={profile.name} readOnly disabled />
            </label>
            <label>
              Số điện thoại *
              <input value={profile.phone ?? ""} placeholder="Chưa cập nhật" readOnly disabled />
            </label>
            <label>
              Email
              <input value={profile.email} readOnly disabled />
            </label>
            <label>
              Tên đăng nhập
              <input value={profile.username ?? ""} placeholder="—" readOnly disabled />
            </label>
            <label>
              Tỉnh / thành *
              <input value={profile.address?.provinceName ?? ""} placeholder="Chưa cập nhật" readOnly disabled />
            </label>
            <label>
              Phường / xã *
              <input value={profile.address?.wardName ?? ""} placeholder="Chưa cập nhật" readOnly disabled />
            </label>
            <label className="field-wide">
              Số nhà, tên đường (Địa chỉ nhận hàng) *
              <input value={profile.address?.streetAddress ?? ""} placeholder="Chưa cập nhật" readOnly disabled />
            </label>
          </div>

          {notice && <p className="account-notice" role="status">{notice}</p>}

          <div className="account-profile-form__actions">
            <button
              className="button button--primary"
              type="button"
              onClick={() => {
                setEditing(true);
                setError("");
                setNotice("");
              }}
            >
              Chỉnh sửa hồ sơ
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
