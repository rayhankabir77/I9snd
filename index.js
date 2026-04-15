/**
 * Raybil World - Telegram Gatekeeper Bot
 * Powered by Cloudflare Workers & Supabase
 */

// তোমার দেওয়া তথ্যগুলো সরাসরি এখানে বসিয়ে দিচ্ছি
const SUPABASE_URL = "https://jjevliuuyrlhhasxcdmc.supabase.co";
const SUPABASE_KEY = "sb_publishable_9F4tebwyaM0mCz1RwSvIfw_cpQJqB-f";
const BOT_TOKEN = "8711531840:AAFYTlYEt0ji7R2LqKfp89DWagJ2mJlr0Bg";

export default {
  async fetch(request, env) {
    if (request.method === "POST") {
      try {
        const payload = await request.json();

        // ১. জয়েন রিকোয়েস্ট হ্যান্ডেলার (যখন কেউ রিকোয়েস্ট অ্যাপ্রুভাল লিঙ্কে ক্লিক করবে)
        if (payload.chat_join_request) {
          const joinRequest = payload.chat_join_request;
          const userId = joinRequest.from_user.id;
          const chatId = joinRequest.chat.id;
          const firstName = joinRequest.from_user.first_name || "User";

          // সুপাবেস থেকে ইউজার স্ট্যাটাস চেক করা
          const userStatus = await checkUserVerification(userId);

          if (userStatus === true) {
            // ভেরিফাইড হলে অ্যাপ্রুভ এবং ওয়েলকাম
            await telegramApi("approveChatJoinRequest", { chat_id: chatId, user_id: userId });
            await telegramApi("sendMessage", {
              chat_id: userId,
              text: `অভিনন্দন ${firstName}! আপনি ভেরিফাইড ইউজার হিসেবে Raybil World গ্রুপে যুক্ত হয়েছেন।`
            });
          } else {
            // ভেরিফাইড না হলে ডিক্লাইন এবং ২ ঘণ্টার জন্য ব্লক/ব্যান
            await telegramApi("declineChatJoinRequest", { chat_id: chatId, user_id: userId });
            
            // ২ ঘণ্টার জন্য ব্যান (টেলিগ্রাম সেকেন্ডে হিসাব করে)
            const banUntil = Math.floor(Date.now() / 1000) + (2 * 60 * 60);
            await telegramApi("banChatMember", {
              chat_id: chatId,
              user_id: userId,
              until_date: banUntil
            });

            await telegramApi("sendMessage", {
              chat_id: userId,
              text: `দুঃখিত! আপনি ভেরিফাইড নন। আপনাকে ২ ঘণ্টার জন্য ব্লক করা হয়েছে।`
            });
          }
        }

        // ২. পাবলিক গ্রুপের জন্য ব্যাকআপ লজিক (যদি কেউ সরাসরি ঢুকে পড়ে)
        if (payload.message && payload.message.new_chat_members) {
          const chatId = payload.message.chat.id;
          const messageId = payload.message.message_id;

          for (const member of payload.message.new_chat_members) {
            if (member.is_bot) continue;

            const isVerified = await checkUserVerification(member.id);
            if (!isVerified) {
              // ভেরিফাইড না হলে সাথে সাথে বের করে দেওয়া
              await telegramApi("banChatMember", { chat_id: chatId, user_id: member.id });
              // জয়েন মেসেজ ডিলিট করা যেন গ্রুপ ক্লিন থাকে
              await telegramApi("deleteMessage", { chat_id: chatId, message_id: messageId });
            }
          }
        }

      } catch (error) {
        console.error("Worker Error:", error.message);
      }
    }
    return new Response("Raybil World Bot is Active", { status: 200 });
  }
};

// সুপাবেস চেক করার ফাংশন
async function checkUserVerification(uid) {
  try {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/users?uid=eq.${uid}&select=is_verified`, {
      headers: {
        "apikey": SUPABASE_KEY,
        "Authorization": `Bearer ${SUPABASE_KEY}`,
        "Content-Type": "application/json"
      }
    });
    const data = await response.json();
    return data.length > 0 && data[0].is_verified === true;
  } catch (e) {
    return false;
  }
}

// টেলিগ্রাম এপিআই কল করার ফাংশন
async function telegramApi(method, body) {
  return fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
}
