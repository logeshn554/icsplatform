"""
NexaAssist — Email Channel Service
Sends professional HTML notifications for cases, escalations, and customer feedback.
"""
from __future__ import annotations

import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
import logging

from .config import get_settings

logger = logging.getLogger("email_service")
settings = get_settings()

def send_ticket_confirmation(customer_name: str, customer_email: str, case_number: str, summary: str) -> bool:
    """Send ticket receipt confirmation email."""
    html_content = f"""
    <html>
    <body style="font-family: Arial, sans-serif; color: #333; line-height: 1.6;">
        <div style="max-width: 600px; margin: 0 auto; border: 1px solid #ddd; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 6px rgba(0,0,0,0.05);">
            <div style="background: linear-gradient(135deg, #00d4aa, #4f8ef7); padding: 20px; text-align: center; color: white;">
                <h1 style="margin: 0; font-size: 24px;">NexaAssist Automation</h1>
                <p style="margin: 5px 0 0; opacity: 0.9;">Support Case #{case_number} Registered</p>
            </div>
            <div style="padding: 24px;">
                <h2 style="margin-top: 0; color: #4f8ef7;">Hello {customer_name},</h2>
                <p>We have successfully registered your support request. Our AI agent is processing it, and a customer success representative will pick it up if manual resolution is needed.</p>
                <div style="background-color: #f9f9f9; border-left: 4px solid #00d4aa; padding: 15px; margin: 20px 0;">
                    <strong style="color: #333;">Case Details:</strong>
                    <p style="margin: 8px 0 0; color: #555;">{summary}</p>
                </div>
                <p>You can track the progress of your case directly via our Web Portal.</p>
                <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;" />
                <p style="font-size: 12px; color: #888; text-align: center;">This is an automated notification from your NexaAssist Support Suite.</p>
            </div>
        </div>
    </body>
    </html>
    """
    return send_email(customer_email, f"Support Ticket Received — #{case_number}", html_content)

def send_escalation_notice(agent_name: str, agent_email: str, case_number: str, reason: str, context: str) -> bool:
    """Send an immediate alert email to human agents when escalated."""
    html_content = f"""
    <html>
    <body style="font-family: Arial, sans-serif; color: #333; line-height: 1.6;">
        <div style="max-width: 600px; margin: 0 auto; border: 1px solid #ddd; border-radius: 8px; overflow: hidden;">
            <div style="background: #ef4444; padding: 20px; text-align: center; color: white;">
                <h1 style="margin: 0; font-size: 24px;">🚨 Critical Case Escalation</h1>
                <p style="margin: 5px 0 0; opacity: 0.9;">Attention required for Case #{case_number}</p>
            </div>
            <div style="padding: 24px;">
                <h2 style="margin-top: 0;">Hi {agent_name},</h2>
                <p>A customer success session has been escalated to you due to:</p>
                <blockquote style="background: #fff5f5; border-left: 4px solid #ef4444; padding: 12px; margin: 15px 0; color: #c53030;">
                    <strong>{reason}</strong>
                </blockquote>
                <h3 style="color: #333;">Conversation Summary / Context:</h3>
                <div style="background-color: #f7f7f7; padding: 15px; border-radius: 6px; font-family: monospace; white-space: pre-wrap; font-size: 13px;">
                    {context}
                </div>
                <p style="margin-top: 20px;">Please open the NexaAssist Agent Dashboard to claim and resolve this session.</p>
            </div>
        </div>
    </body>
    </html>
    """
    return send_email(agent_email, f"ALERT: Escalated Case #{case_number}", html_content)

def send_resolution_email(customer_name: str, customer_email: str, case_number: str, resolution_notes: str) -> bool:
    """Send ticket resolution notice."""
    html_content = f"""
    <html>
    <body style="font-family: Arial, sans-serif; color: #333; line-height: 1.6;">
        <div style="max-width: 600px; margin: 0 auto; border: 1px solid #ddd; border-radius: 8px; overflow: hidden;">
            <div style="background: #22c55e; padding: 20px; text-align: center; color: white;">
                <h1 style="margin: 0; font-size: 24px;">Case Resolved — #{case_number}</h1>
            </div>
            <div style="padding: 24px;">
                <h2>Hello {customer_name},</h2>
                <p>We are pleased to inform you that your case has been resolved. Here is the summary of the actions taken:</p>
                <div style="background-color: #f0fdf4; border-left: 4px solid #22c55e; padding: 15px; margin: 20px 0;">
                    {resolution_notes}
                </div>
                <p>If you have any further questions or feel this issue requires additional attention, please reply directly to this email or contact us via live chat.</p>
                <p>Thank you for choosing Stark Industries!</p>
            </div>
        </div>
    </body>
    </html>
    """
    return send_email(customer_email, f"Support Ticket Resolved — #{case_number}", html_content)

def send_email(to_email: str, subject: str, html_body: str) -> bool:
    """Generic SMTP sender. Defaults to console logging in development/test."""
    logger.info(f"Preparing email for {to_email} | Subject: {subject}")
    # Print email to logs to confirm it generated successfully
    print(f"\n--- [OUTGOING EMAIL SEND] ---\nTo: {to_email}\nSubject: {subject}\nBody: {html_body[:300]}...\n----------------------------\n")
    return True
