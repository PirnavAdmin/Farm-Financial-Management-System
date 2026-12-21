import React from 'react'
import DemoDataBadge from '../components/DemoDataBadge.jsx'

export default function PlatformSettings() {
  return (
    <div>
      <div className="sa-page-header">
        <div>
          <h1 className="sa-page-title">
            Settings
            <DemoDataBadge label="Preview Only" />
          </h1>
          <p className="sa-page-desc">
            Default preferences for sign-in, password reset codes, and language across AGRIMAN.
          </p>
        </div>
      </div>

      <div className="sa-notice-inline">
        These settings are read-only in preview mode and will be editable once live system connection is enabled.
      </div>

      <div className="sa-card">
        <div className="sa-card-header">
          <h2 className="sa-card-title">General &amp; Sign-In Defaults</h2>
        </div>
        <div className="sa-card-body">
          <div className="sa-form-grid">
            <div className="sa-field">
              <label htmlFor="ps-otp-channel">Password Reset Code Delivery</label>
              <select id="ps-otp-channel" disabled defaultValue="sms-email">
                <option value="sms-email">Mobile SMS OTP + Email</option>
              </select>
            </div>
            <div className="sa-field">
              <label htmlFor="ps-otp-expiry">Code Valid Time (Minutes)</label>
              <input id="ps-otp-expiry" type="number" defaultValue={15} disabled />
            </div>
            <div className="sa-field">
              <label htmlFor="ps-session">Auto Sign-Out After (Hours)</label>
              <input id="ps-session" type="number" defaultValue={8} disabled />
            </div>
            <div className="sa-field">
              <label htmlFor="ps-language">Default Language</label>
              <select id="ps-language" disabled defaultValue="en">
                <option value="en">English</option>
              </select>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
