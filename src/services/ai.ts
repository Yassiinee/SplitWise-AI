import { GoogleGenAI, Type } from "@google/genai";
import { ReceiptData } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

export async function parseReceipt(base64Image: string): Promise<ReceiptData> {
  const model = "gemini-3.1-pro-preview";
  
  const prompt = `
    Analyze this receipt image and extract the following information in JSON format:
    - items: An array of objects, each with 'name' (string) and 'price' (number).
    - subtotal: The sum of all items before tax and tip.
    - tax: The tax amount.
    - tip: The tip amount (if present, otherwise 0).
    - total: The final total amount.

    Ensure all prices are numbers. If an item has a quantity, include it in the name (e.g., "2x Burger").
  `;

  const result = await ai.models.generateContent({
    model,
    contents: [
      {
        parts: [
          { text: prompt },
          {
            inlineData: {
              mimeType: "image/jpeg",
              data: base64Image.split(',')[1] || base64Image
            }
          }
        ]
      }
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                price: { type: Type.NUMBER }
              },
              required: ["name", "price"]
            }
          },
          subtotal: { type: Type.NUMBER },
          tax: { type: Type.NUMBER },
          tip: { type: Type.NUMBER },
          total: { type: Type.NUMBER }
        },
        required: ["items", "subtotal", "tax", "total"]
      }
    }
  });

  const data = JSON.parse(result.text || '{}');
  return {
    items: (data.items || []).map((item: any, index: number) => ({
      name: item.name || 'Unknown Item',
      price: typeof item.price === 'number' ? item.price : 0,
      id: `item-${index}`,
      assignedTo: []
    })),
    subtotal: typeof data.subtotal === 'number' ? data.subtotal : 0,
    tax: typeof data.tax === 'number' ? data.tax : 0,
    tip: typeof data.tip === 'number' ? data.tip : 0,
    total: typeof data.total === 'number' ? data.total : 0
  };
}

export async function interpretCommand(
  command: string, 
  items: { id: string; name: string }[]
): Promise<{ assignments: { itemName: string; users: string[] }[] }> {
  const model = "gemini-3-flash-preview";
  
  const prompt = `
    The user wants to assign items from a receipt to specific people.
    Current items: ${items.map(i => i.name).join(', ')}
    Command: "${command}"

    Identify which items are being assigned to which users. 
    Return a JSON object with an 'assignments' array.
    Each assignment should have 'itemName' (matching one of the current items as closely as possible) and 'users' (an array of names).
    
    Example: "Dhruv had the nachos" -> { assignments: [{ itemName: "nachos", users: ["Dhruv"] }] }
    Example: "Sarah and Sue shared the pizza" -> { assignments: [{ itemName: "pizza", users: ["Sarah", "Sue"] }] }
  `;

  const result = await ai.models.generateContent({
    model,
    contents: [{ parts: [{ text: prompt }] }],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          assignments: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                itemName: { type: Type.STRING },
                users: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING }
                }
              },
              required: ["itemName", "users"]
            }
          }
        },
        required: ["assignments"]
      }
    }
  });

  return JSON.parse(result.text || '{"assignments": []}');
}

export async function generateTestReceipt(): Promise<string> {
  const model = 'gemini-2.5-flash-image';
  
  const response = await ai.models.generateContent({
    model,
    contents: {
      parts: [
        {
          text: 'A high-resolution, realistic photo of a restaurant receipt from "Bistro 22". The receipt should clearly list: 1x Truffle Fries ($14.00), 2x Classic Burger ($32.00), 1x Margherita Pizza ($18.00), 2x Craft Beer ($16.00), 1x Soda ($4.00). It should show a Subtotal of $84.00, Tax (8.5%) of $7.14, and a Total of $91.14. The receipt is lying on a dark marble tabletop with natural lighting.',
        },
      ],
    },
    config: {
      imageConfig: {
        aspectRatio: "3:4"
      }
    }
  });

  for (const part of response.candidates[0].content.parts) {
    if (part.inlineData) {
      return `data:image/png;base64,${part.inlineData.data}`;
    }
  }
  
  throw new Error("Failed to generate image");
}
